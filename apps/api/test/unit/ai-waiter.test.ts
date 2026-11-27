import { describe, expect, it } from 'vitest';

import { AiWaiterService } from '../../src/modules/ai-waiter/ai-waiter.service.js';
import { FakeWaiterAdapter } from '../../src/modules/ai-waiter/fake-waiter.adapter.js';
import {
  normalizeTurkishForSpeech,
  splitSpeechChunks,
} from '../../src/modules/ai-waiter/speech-normalizer.js';
import { CartPricingAuthorityService } from '../../src/modules/cart/cart-pricing-authority.service.js';
import { CartPricingService } from '../../src/modules/cart/cart-pricing.service.js';
import { CartService } from '../../src/modules/cart/cart.service.js';
import { CatalogService } from '../../src/modules/catalog/catalog.service.js';

describe('AiWaiterService (ADR-027)', () => {
  async function createHarness() {
    const catalog = new CatalogService();
    const category = await catalog.createCategory({
      slug: 'menuler',
      name: 'Menüler',
      displayOrder: 1,
    });
    const fireMenu = await catalog.createProduct({
      categoryId: category.id,
      slug: 'fire-menu',
      name: 'Fire Menü',
      description: 'Acılı özel burger menüsü',
      basePriceMinor: 34900n,
      currency: 'TRY',
      displayOrder: 1,
    });
    const cola = await catalog.createProduct({
      categoryId: category.id,
      slug: 'kola',
      name: 'Kola',
      description: '330ml soğuk kola',
      basePriceMinor: 6500n,
      currency: 'TRY',
      displayOrder: 2,
    });

    const cartService = new CartService();
    const pricingAuthority = new CartPricingAuthorityService(catalog);
    const pricingService = new CartPricingService();
    const adapter = new FakeWaiterAdapter();
    const service = new AiWaiterService(
      adapter,
      catalog,
      cartService,
      pricingAuthority,
      pricingService,
    );

    return { service, fireMenu, cola };
  }

  it('proposes server-priced draft items and adds them to cart on confirmation', async () => {
    const { service, fireMenu } = await createHarness();
    const principal = { guestSessionId: 'guest-ai-waiter-1' };

    const turn1 = await service.chat(principal, {
      message: '1 adet fire menü istiyorum',
      history: [],
      pendingDrafts: [],
    });

    expect(turn1.cartChanged).toBe(false);
    expect(turn1.draftItems).toHaveLength(1);
    expect(turn1.draftItems[0]?.productId).toBe(fireMenu.id);
    expect(turn1.draftItems[0]?.lineTotalMinor).toBe('34900');

    const turn2 = await service.chat(principal, {
      message: 'Evet, sepete ekle',
      history: [
        { role: 'user', text: '1 adet fire menü istiyorum' },
        { role: 'assistant', text: turn1.reply },
      ],
      pendingDrafts: turn1.draftItems,
    });

    expect(turn2.cartChanged).toBe(true);
    expect(turn2.appliedActions).toHaveLength(1);
    expect(turn2.appliedActions[0]?.type).toBe('ADDED_TO_CART');
    expect(turn2.cartItemCount).toBe(1);
    expect(turn2.cartSubtotalMinor).toBe('34900');
  });

  it('adds items directly through confirmDrafts with authoritative pricing', async () => {
    const { service, fireMenu, cola } = await createHarness();
    const principal = { guestSessionId: 'guest-ai-waiter-2' };

    const res = await service.confirmDrafts(principal, [
      {
        productId: fireMenu.id,
        quantity: 1,
        modifierIds: [],
        removalIngredientIds: [],
      },
      {
        productId: cola.id,
        quantity: 2,
        modifierIds: [],
        removalIngredientIds: [],
      },
    ]);

    expect(res.cartChanged).toBe(true);
    expect(res.cartItemCount).toBe(3);
    expect(res.cartSubtotalMinor).toBe('47900');
  });

  it('normalizes Turkish menu abbreviations and all-caps names for fluent speech', () => {
    const out = normalizeTurkishForSpeech(
      '1x HOME CLASSIC BURGER (130 gr) + COCA COLA — ₺549,90 🍔',
    );
    expect(out).toBe('1 adet Home Klasik Burger (130 gram) + Koka Kola — 549 lira 90 kuruş');

    const chunks = splitSpeechChunks(
      'Harika seçim! Home Klasik Burger için 100 gram mı yoksa 130 gram mı olsun? Yanına soğuk bir içecek de ekleyelim mi?',
      80,
    );
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.every((c) => c.length <= 80)).toBe(true);
  });
});
