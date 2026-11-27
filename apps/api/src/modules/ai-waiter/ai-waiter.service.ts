import crypto from 'node:crypto';

import type {
  AiWaiterAppliedAction,
  AiWaiterChatRequest,
  AiWaiterChatResponse,
  AiWaiterConfirmItem,
  AiWaiterDraftItem,
  AiWaiterSpeakResponse,
} from '@fastfood/contracts';
import { ErrorCodes } from '@fastfood/contracts';
import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { CartPricingAuthorityService } from '../cart/cart-pricing-authority.service.js';
import { CartPricingService } from '../cart/cart-pricing.service.js';
import { CartService, type CartDto } from '../cart/cart.service.js';
import { CatalogService } from '../catalog/catalog.service.js';

import { AiWaiterTtsService } from './ai-waiter-tts.service.js';
import {
  AI_WAITER_PROVIDER_TOKEN,
  type AiWaiterCandidateItem,
  type AiWaiterMenuProduct,
  type AiWaiterProvider,
} from './ai-waiter.provider.js';

export interface AiWaiterPrincipal {
  userId?: string;
  guestSessionId?: string;
}

interface MenuCacheEntry {
  expiresAt: number;
  items: AiWaiterMenuProduct[];
}

const MENU_CACHE_TTL_MS = 60_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 24;

@Injectable()
export class AiWaiterService {
  readonly #logger = new Logger(AiWaiterService.name);
  readonly #menuCache = new Map<string, MenuCacheEntry>();
  readonly #rateBuckets = new Map<string, number[]>();

  constructor(
    @Inject(AI_WAITER_PROVIDER_TOKEN) private readonly provider: AiWaiterProvider,
    @Inject(CatalogService) private readonly catalogService: CatalogService,
    @Inject(CartService) private readonly cartService: CartService,
    @Inject(CartPricingAuthorityService)
    private readonly pricingAuthority: CartPricingAuthorityService,
    @Inject(CartPricingService) private readonly pricingService: CartPricingService,
    @Inject(AiWaiterTtsService) private readonly ttsService?: AiWaiterTtsService,
  ) {}

  async chat(
    principal: AiWaiterPrincipal,
    input: AiWaiterChatRequest,
  ): Promise<AiWaiterChatResponse> {
    this.#enforceRateLimit(principal);
    const cart = await this.#resolveCart(principal);
    const menu = await this.#loadBranchMenu(input.branchId);
    const menuById = new Map(menu.map((m) => [m.id, m]));

    const cartLines = cart.lineItems.map((line) => ({
      lineId: line.id,
      productId: line.productId,
      productName: menuById.get(line.productId)?.name ?? 'Ürün',
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinorSnapshot.toString(),
    }));

    let modelOutput;
    try {
      modelOutput = await this.provider.generateTurn({
        message: input.message,
        audioBase64: input.audioBase64,
        audioMimeType: input.audioMimeType,
        history: input.history,
        pendingDrafts: input.pendingDrafts,
        menu,
        cartLines,
      });
    } catch (err) {
      this.#logger.warn(
        `AI waiter provider (${this.provider.name}) failed: ${
          err instanceof Error ? err.message : 'unknown'
        }`,
      );
      const summary = this.#summarizeCart(cart);
      return {
        reply:
          'Şu an garson asistanına ulaşırken kısa bir gecikme oldu. Birazdan tekrar deneyebilir veya menüden doğrudan seçim yapabilirsiniz.',
        quickReplies: [{ label: 'Tekrar dene', value: input.message || 'Menü önerir misin?' }],
        draftItems: input.pendingDrafts,
        appliedActions: [],
        cartChanged: false,
        ...summary,
      };
    }

    let currentCart = cart;
    let cartChanged = false;
    const appliedActions: AiWaiterAppliedAction[] = [];

    // 1. Apply confirmed additions through server-authoritative pricing.
    for (const candidate of modelOutput.confirmItems) {
      const added = await this.#addCandidateToCart(currentCart.id, candidate, menuById);
      if (added) {
        currentCart = added.cart;
        cartChanged = true;
        appliedActions.push(added.action);
      }
    }

    // 2. Apply cart quantity updates.
    for (const upd of modelOutput.updateCartLines) {
      const existing = currentCart.lineItems.find((l) => l.id === upd.lineId);
      if (!existing) continue;
      try {
        currentCart = await this.cartService.updateLine(currentCart.id, upd.lineId, {
          quantity: upd.quantity,
        });
        cartChanged = true;
        appliedActions.push({
          type: 'UPDATED_CART_LINE',
          productName: menuById.get(existing.productId)?.name ?? 'Ürün',
          quantity: upd.quantity,
        });
      } catch {
        // Ignore stale or invalid cart line updates safely.
      }
    }

    // 3. Apply cart removals.
    for (const lineId of modelOutput.removeCartLineIds) {
      const existing = currentCart.lineItems.find((l) => l.id === lineId);
      if (!existing) continue;
      try {
        currentCart = await this.cartService.removeLine(currentCart.id, lineId);
        cartChanged = true;
        appliedActions.push({
          type: 'REMOVED_CART_LINE',
          productName: menuById.get(existing.productId)?.name ?? 'Ürün',
        });
      } catch {
        // Ignore stale line id safely.
      }
    }

    // 4. Price pending draft items authoritatively from catalog.
    // Do not surface a confirmation card while any multi-variant product in the
    // draft still lacks a chosen variant (the waiter is still asking questions).
    const hasUnchosenVariant = modelOutput.draftItems.some((candidate) => {
      const product = menuById.get(candidate.productId);
      return Boolean(product && product.variants.length > 1 && !candidate.productVariantId);
    });

    const draftItems: AiWaiterDraftItem[] = [];
    if (!hasUnchosenVariant) {
      for (const candidate of modelOutput.draftItems) {
        const priced = await this.#priceDraftCandidate(candidate, menuById);
        if (priced) {
          draftItems.push(priced);
        }
      }
    }

    const summary = this.#summarizeCart(currentCart);
    // After items are added to the cart, strip any redundant "confirm cart/order"
    // quick replies; the UI surfaces a direct "Ödemeye Geç" (/checkout) button.
    const quickReplies =
      appliedActions.length > 0
        ? modelOutput.quickReplies.filter(
            (qr) => !/\b(sepeti onayla|siparişi onayla|sepete ekle|onayla)\b/i.test(qr.label),
          )
        : modelOutput.quickReplies;

    return {
      reply: modelOutput.reply,
      userTranscript: modelOutput.userTranscript,
      quickReplies,
      draftItems,
      appliedActions,
      cartChanged,
      ...summary,
    };
  }

  async confirmDrafts(
    principal: AiWaiterPrincipal,
    items: AiWaiterConfirmItem[],
    branchId?: string,
  ): Promise<AiWaiterChatResponse> {
    this.#enforceRateLimit(principal);
    let currentCart = await this.#resolveCart(principal);
    const menu = await this.#loadBranchMenu(branchId);
    const menuById = new Map(menu.map((m) => [m.id, m]));

    const appliedActions: AiWaiterAppliedAction[] = [];
    let cartChanged = false;

    for (const item of items) {
      const added = await this.#addCandidateToCart(
        currentCart.id,
        {
          productId: item.productId,
          productVariantId: item.productVariantId,
          quantity: item.quantity,
          modifierIds: item.modifierIds,
          removalIngredientIds: item.removalIngredientIds,
          deliveryNote: item.deliveryNote,
        },
        menuById,
      );
      if (added) {
        currentCart = added.cart;
        cartChanged = true;
        appliedActions.push(added.action);
      }
    }

    const summary = this.#summarizeCart(currentCart);
    const names = appliedActions.map((a) => `${a.quantity ?? 1}x ${a.productName}`).join(', ');
    return {
      reply:
        appliedActions.length > 0
          ? `Harika! ${names} sepetinize eklendi. Yanında içecek veya başka bir şey ister misiniz?`
          : 'Seçilen ürünler şu an eklenemedi. Menüden başka bir ürün seçebilir misiniz?',
      quickReplies: [
        { label: 'İçecek öner', value: 'Yanında soğuk bir içecek önerir misin?' },
        { label: 'Tatlı öner', value: 'Tatlı olarak ne var?' },
      ],
      draftItems: [],
      appliedActions,
      cartChanged,
      ...summary,
    };
  }

  async speak(
    principal: AiWaiterPrincipal,
    text: string,
  ): Promise<AiWaiterSpeakResponse | null> {
    this.#enforceRateLimit(principal);
    const synthFn = this.provider.synthesizeSpeech;
    const geminiSynth = synthFn
      ? (spoken: string) => synthFn.call(this.provider, spoken)
      : undefined;
    if (this.ttsService) {
      return this.ttsService.synthesize(text, geminiSynth);
    }
    return geminiSynth ? geminiSynth(text) : null;
  }

  async #addCandidateToCart(
    cartId: string,
    candidate: AiWaiterCandidateItem,
    menuById: Map<string, AiWaiterMenuProduct>,
  ): Promise<{ cart: CartDto; action: AiWaiterAppliedAction } | null> {
    const product = menuById.get(candidate.productId);
    if (!product) return null;

    const validVariantId =
      candidate.productVariantId &&
      product.variants.some((v) => v.id === candidate.productVariantId)
        ? candidate.productVariantId
        : undefined;

    const validModifierIds = new Set(
      product.modifierGroups.flatMap((g) => g.modifiers.map((m) => m.id)),
    );
    const modifiers = candidate.modifierIds
      .filter((id) => validModifierIds.has(id))
      .map((modifierId) => ({ modifierId, priceDeltaMinorSnapshot: 0n }));

    const validRemovalIds = new Set(product.removalOptions.map((r) => r.id));
    const removals = candidate.removalIngredientIds
      .filter((id) => validRemovalIds.has(id))
      .map((ingredientId) => ({ ingredientId }));

    try {
      const priced = await this.pricingAuthority.priceAddLine({
        productId: product.id,
        productVariantId: validVariantId,
        quantity: candidate.quantity,
        modifiers: modifiers.length > 0 ? modifiers : undefined,
        removals: removals.length > 0 ? removals : undefined,
        deliveryNote: candidate.deliveryNote,
      });

      const updatedCart = await this.cartService.addLine(cartId, {
        productId: priced.productId,
        productVariantId: priced.productVariantId,
        quantity: priced.quantity,
        unitPriceMinorSnapshot: priced.unitPriceMinor,
        currencySnapshot: priced.currency,
        deliveryNote: candidate.deliveryNote,
        modifiers: priced.modifiers.map((m) => ({
          modifierId: m.modifierId,
          priceDeltaMinorSnapshot: m.priceDeltaMinor,
        })),
        removals: priced.removals,
      });

      const modSum = priced.modifiers.reduce((acc, m) => acc + m.priceDeltaMinor, 0n);
      const lineTotal = (priced.unitPriceMinor + modSum) * BigInt(priced.quantity);

      return {
        cart: updatedCart,
        action: {
          type: 'ADDED_TO_CART',
          productName: product.name,
          quantity: priced.quantity,
          lineTotalMinor: lineTotal.toString(),
        },
      };
    } catch {
      return null;
    }
  }

  async #priceDraftCandidate(
    candidate: AiWaiterCandidateItem,
    menuById: Map<string, AiWaiterMenuProduct>,
  ): Promise<AiWaiterDraftItem | null> {
    const product = menuById.get(candidate.productId);
    if (!product) return null;

    const variant = candidate.productVariantId
      ? product.variants.find((v) => v.id === candidate.productVariantId)
      : undefined;

    const modifierLookup = new Map(
      product.modifierGroups.flatMap((g) => g.modifiers.map((m) => [m.id, m] as const)),
    );
    const removalLookup = new Map(product.removalOptions.map((r) => [r.id, r] as const));

    const modifiers = candidate.modifierIds
      .map((id) => modifierLookup.get(id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
    const removals = candidate.removalIngredientIds
      .map((id) => removalLookup.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    try {
      const priced = await this.pricingAuthority.priceAddLine({
        productId: product.id,
        productVariantId: variant?.id,
        quantity: candidate.quantity,
        modifiers:
          modifiers.length > 0
            ? modifiers.map((m) => ({ modifierId: m.id, priceDeltaMinorSnapshot: 0n }))
            : undefined,
        removals:
          removals.length > 0
            ? removals.map((r) => ({ ingredientId: r.id }))
            : undefined,
        deliveryNote: candidate.deliveryNote,
      });

      const modSum = priced.modifiers.reduce((acc, m) => acc + m.priceDeltaMinor, 0n);
      const lineTotal = (priced.unitPriceMinor + modSum) * BigInt(priced.quantity);

      return {
        draftId: crypto.randomUUID(),
        productId: product.id,
        productName: product.name,
        productVariantId: variant?.id,
        variantName: variant?.name,
        quantity: priced.quantity,
        modifiers: priced.modifiers.map((m) => ({
          modifierId: m.modifierId,
          name: modifierLookup.get(m.modifierId)?.name ?? 'Ekstra',
          priceDeltaMinor: m.priceDeltaMinor.toString(),
        })),
        removals: priced.removals.map((r) => ({
          ingredientId: r.ingredientId,
          name: removalLookup.get(r.ingredientId)?.name ?? 'Malzeme',
        })),
        deliveryNote: candidate.deliveryNote,
        unitPriceMinor: priced.unitPriceMinor.toString(),
        lineTotalMinor: lineTotal.toString(),
        currency: priced.currency,
      };
    } catch {
      return null;
    }
  }

  async #loadBranchMenu(branchId?: string): Promise<AiWaiterMenuProduct[]> {
    const cacheKey = branchId ?? 'default';
    const cached = this.#menuCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.items;
    }

    const products = await this.catalogService.listProducts(undefined, false, { branchId });
    const details = await Promise.all(
      products.slice(0, 60).map(async (p) => {
        try {
          const detail = await this.catalogService.getStorefrontProductDetail(p.id, {
            branchId,
          });
          if (!detail.isAvailable) return null;
          return {
            id: detail.id,
            name: detail.name,
            categoryName: detail.categoryName ?? 'Menü',
            description: detail.description ?? null,
            basePriceMinor: detail.basePriceMinor.toString(),
            currency: detail.currency,
            spiceLevel: detail.spiceLevel ?? null,
            variants: detail.variants.map((v) => ({
              id: v.id,
              name: v.name,
              priceMinor: v.priceMinor.toString(),
            })),
            modifierGroups: detail.modifierGroups.map((g) => ({
              id: g.id,
              name: g.name,
              selectionMin: g.selectionMin,
              selectionMax: g.selectionMax,
              modifiers: g.modifiers.map((m) => ({
                id: m.id,
                name: m.name,
                priceDeltaMinor: m.priceDeltaMinor.toString(),
              })),
            })),
            removalOptions: detail.removalOptions.map((r) => ({
              id: r.id,
              name: r.name,
            })),
            recommendations: detail.recommendations.slice(0, 4).map((rec) => ({
              id: rec.id,
              name: rec.name,
            })),
          } satisfies AiWaiterMenuProduct;
        } catch {
          return null;
        }
      }),
    );

    const items = details.filter((d): d is AiWaiterMenuProduct => d !== null);
    this.#menuCache.set(cacheKey, {
      expiresAt: Date.now() + MENU_CACHE_TTL_MS,
      items,
    });
    return items;
  }

  async #resolveCart(principal: AiWaiterPrincipal): Promise<CartDto> {
    if (principal.userId) {
      return this.cartService.getOrCreateCustomerCart(principal.userId);
    }
    if (principal.guestSessionId) {
      return this.cartService.getOrCreateGuestCart(principal.guestSessionId);
    }
    throw new HttpException(
      {
        error: {
          code: ErrorCodes.AUTH_UNAUTHENTICATED,
          message: 'Customer session or X-Session-Id header is required.',
        },
      },
      HttpStatus.UNAUTHORIZED,
    );
  }

  #summarizeCart(cart: CartDto): {
    cartItemCount: number;
    cartSubtotalMinor: string;
    currency: string;
  } {
    const quote = this.pricingService.quote(
      cart.lineItems.map((line) => ({
        unitPriceMinor: line.unitPriceMinorSnapshot,
        modifierDeltaMinor: line.modifiers.reduce(
          (acc, m) => acc + m.priceDeltaMinorSnapshot,
          0n,
        ),
        quantity: line.quantity,
      })),
      cart.lineItems[0]?.currencySnapshot ?? 'TRY',
    );
    const cartItemCount = cart.lineItems.reduce((acc, l) => acc + l.quantity, 0);
    return {
      cartItemCount,
      cartSubtotalMinor: quote.subtotalMinor.toString(),
      currency: quote.currency,
    };
  }

  #enforceRateLimit(principal: AiWaiterPrincipal): void {
    const key = principal.userId ?? principal.guestSessionId ?? 'anon';
    const now = Date.now();
    const bucket = (this.#rateBuckets.get(key) ?? []).filter(
      (ts) => now - ts < RATE_LIMIT_WINDOW_MS,
    );
    if (bucket.length >= RATE_LIMIT_MAX_REQUESTS) {
      throw new HttpException(
        {
          error: {
            code: ErrorCodes.RATE_LIMITED,
            message: 'Çok fazla istek gönderdiniz. Lütfen birkaç saniye bekleyin.',
          },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    bucket.push(now);
    this.#rateBuckets.set(key, bucket);
  }
}
