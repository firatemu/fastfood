import { Injectable } from '@nestjs/common';

import type {
  AiWaiterCandidateItem,
  AiWaiterModelOutput,
  AiWaiterProvider,
  AiWaiterTurnInput,
} from './ai-waiter.provider.js';

const CONFIRM_RE = /\b(evet|onay|onaylıyorum|ekle|tamam|olur|olsun|sepete at|sepete ekle|harika)\b/i;
const REMOVE_RE = /\b(çıkar|sil|iptal|kaldır)\b/i;

function normalizeTr(text: string): string {
  return text
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');
}

function extractQuantity(text: string): number {
  const m = text.match(/\b(\d+)\s*(adet|tane|porsiyon|menü|menu)?\b/i);
  if (!m) return 1;
  const n = Number(m[1]);
  return Number.isInteger(n) && n >= 1 && n <= 20 ? n : 1;
}

/**
 * Deterministic waiter adapter for unit/integration tests and offline dev
 * when `AI_WAITER_PROVIDER=fake` or `GEMINI_API_KEY` is unset.
 */
@Injectable()
export class FakeWaiterAdapter implements AiWaiterProvider {
  readonly name = 'fake';

  async generateTurn(input: AiWaiterTurnInput): Promise<AiWaiterModelOutput> {
    const rawText =
      input.message?.trim() || (input.audioBase64 ? '1 adet burger istiyorum' : '');
    const normalized = normalizeTr(rawText);

    // 1. Confirm pending drafts when the customer agrees.
    if (input.pendingDrafts.length > 0 && CONFIRM_RE.test(rawText)) {
      const confirmItems: AiWaiterCandidateItem[] = input.pendingDrafts.map((d) => ({
        productId: d.productId,
        productVariantId: d.productVariantId,
        quantity: d.quantity,
        modifierIds: d.modifiers.map((m) => m.modifierId),
        removalIngredientIds: d.removals.map((r) => r.ingredientId),
        deliveryNote: d.deliveryNote,
      }));
      return {
        reply: 'Harika, onayladığınız ürünleri sepetinize ekledim! Başka bir isteğiniz var mı?',
        userTranscript: input.audioBase64 ? rawText : undefined,
        quickReplies: [
          { label: 'İçecek öner', value: 'Yanında hangi içecekler var?' },
          { label: 'Sepetim tamam', value: 'Teşekkürler, başka bir şey istemiyorum' },
        ],
        draftItems: [],
        confirmItems,
        updateCartLines: [],
        removeCartLineIds: [],
      };
    }

    // 2. Remove from cart when customer asks to remove an existing line.
    if (REMOVE_RE.test(rawText) && input.cartLines.length > 0) {
      const match = input.cartLines.find((l) =>
        normalized.includes(normalizeTr(l.productName)),
      );
      if (match) {
        return {
          reply: `${match.productName} ürününü sepetinizden çıkardım. Başka nasıl yardımcı olabilirim?`,
          userTranscript: input.audioBase64 ? rawText : undefined,
          quickReplies: [{ label: 'Menü öner', value: 'En çok sevilen menü nedir?' }],
          draftItems: [],
          confirmItems: [],
          updateCartLines: [],
          removeCartLineIds: [match.lineId],
        };
      }
    }

    // 3. Match products from menu.
    const matched = input.menu.filter((p) => {
      const pNorm = normalizeTr(p.name);
      return normalized.includes(pNorm) || pNorm.split(/\s+/).some((w) => w.length >= 4 && normalized.includes(w));
    });

    if (matched.length > 0) {
      const qty = extractQuantity(rawText);
      const first = matched[0];
      if (!first) {
        return {
          reply: 'Nasıl yardımcı olabilirim?',
          quickReplies: [],
          draftItems: [],
          confirmItems: [],
          updateCartLines: [],
          removeCartLineIds: [],
        };
      }
      const chosenVariant =
        first.variants.find((v) => normalized.includes(normalizeTr(v.name))) ??
        first.variants[0];

      const draftItems: AiWaiterCandidateItem[] = matched.slice(0, 3).map((p, idx) => ({
        productId: p.id,
        productVariantId: idx === 0 ? chosenVariant?.id : p.variants[0]?.id,
        quantity: idx === 0 ? qty : 1,
        modifierIds: [],
        removalIngredientIds: [],
      }));

      const quickReplies = [
        ...(first.variants.length > 1
          ? first.variants.slice(0, 2).map((v) => ({ label: v.name, value: `${first.name} ${v.name} olsun` }))
          : []),
        { label: 'Evet, sepete ekle', value: 'Evet, sepete ekle' },
      ].slice(0, 4);

      const variantPrompt =
        first.variants.length > 1
          ? ` Porsiyon olarak ${first.variants.map((v) => v.name).join(' / ')} seçeneklerimiz var.`
          : '';
      const removalPrompt =
        first.removalOptions.length > 0
          ? ` İçinden çıkarmak istediğiniz malzeme (${first.removalOptions
              .slice(0, 3)
              .map((r) => r.name)
              .join(', ')}) var mı?`
          : '';

      return {
        reply: `${qty} adet ${first.name} seçtim.${variantPrompt}${removalPrompt} Hazırsa sepete ekleyeyim mi?`,
        userTranscript: input.audioBase64 ? rawText : undefined,
        quickReplies,
        draftItems,
        confirmItems: [],
        updateCartLines: [],
        removeCartLineIds: [],
      };
    }

    // 4. General greeting / recommendation fallback.
    const suggestions = input.menu.slice(0, 3);
    return {
      reply:
        suggestions.length > 0
          ? `Hoş geldiniz! Size ${suggestions.map((s) => s.name).join(', ')} önerebilirim. Hangisini hazırlayalım?`
          : 'Hoş geldiniz! Nasıl bir lezzet arıyorsunuz?',
      userTranscript: input.audioBase64 ? rawText : undefined,
      quickReplies: suggestions.map((s) => ({
        label: s.name,
        value: `1 adet ${s.name} istiyorum`,
      })),
      draftItems: [],
      confirmItems: [],
      updateCartLines: [],
      removeCartLineIds: [],
    };
  }
}
