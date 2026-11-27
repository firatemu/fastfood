import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import type {
  AiWaiterModelOutput,
  AiWaiterProvider,
  AiWaiterSpeechOutput,
  AiWaiterTurnInput,
} from './ai-waiter.provider.js';

const candidateSchema = z.object({
  productId: z.string().min(1),
  productVariantId: z.string().min(1).optional().nullable(),
  quantity: z.number().int().min(1).max(50).default(1),
  modifierIds: z.array(z.string().min(1)).optional().default([]),
  removalIngredientIds: z.array(z.string().min(1)).optional().default([]),
  deliveryNote: z.string().max(256).optional().nullable(),
});

const rawModelOutputSchema = z.object({
  reply: z.string().min(1),
  userTranscript: z.string().optional().nullable(),
  quickReplies: z
    .array(
      z.object({
        label: z.string().min(1).max(64),
        value: z.string().min(1).max(200),
      }),
    )
    .optional()
    .default([]),
  draftItems: z.array(candidateSchema).optional().default([]),
  confirmItems: z.array(candidateSchema).optional().default([]),
  updateCartLines: z
    .array(
      z.object({
        lineId: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
      }),
    )
    .optional()
    .default([]),
  removeCartLineIds: z.array(z.string().min(1)).optional().default([]),
});

function buildSystemInstruction(input: AiWaiterTurnInput): string {
  const compactMenu = input.menu.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.categoryName,
    priceTL: (Number(p.basePriceMinor) / 100).toFixed(2),
    spice: p.spiceLevel ?? undefined,
    variants: p.variants.map((v) => ({
      id: v.id,
      name: v.name,
      priceTL: (Number(v.priceMinor) / 100).toFixed(2),
    })),
    modifierGroups: p.modifierGroups.map((g) => ({
      name: g.name,
      min: g.selectionMin,
      max: g.selectionMax,
      options: g.modifiers.map((m) => ({
        id: m.id,
        name: m.name,
        deltaTL: (Number(m.priceDeltaMinor) / 100).toFixed(2),
      })),
    })),
    removals: p.removalOptions.map((r) => ({ id: r.id, name: r.name })),
    recommended: p.recommendations.map((r) => ({ id: r.id, name: r.name })),
  }));

  const compactPending = input.pendingDrafts.map((d) => ({
    productId: d.productId,
    productName: d.productName,
    productVariantId: d.productVariantId,
    variantName: d.variantName,
    quantity: d.quantity,
    modifierIds: d.modifiers.map((m) => m.modifierId),
    removalIngredientIds: d.removals.map((r) => r.ingredientId),
  }));

  return [
    'Sen BURGER HOME restoranının samimi, kibar, sıcak ve profesyonel AI garsonusun.',
    'Türkçe konuş. Cevapların sesli okunacağı için tamamen doğal konuşma dilinde, akıcı ve kısa olsun (en fazla 1-2 cümle).',
    'KONUŞMA DİLİ KURALLARI:',
    '- Ürün adlarını BÜYÜK HARFLE yazma ("HOME CLASSIC BURGER" yerine "Home Classic Burger", "COCA COLA" yerine "Coca Cola" yaz).',
    '- Kısaltma kullanma ("100 gr" yerine "100 gram", "130 gr" yerine "130 gram" yaz).',
    '- Parantez içinde uzun listeler, madde işaretleri, üç nokta (...) veya emoji kullanma; bir garsonun masada konuşacağı gibi doğal bağlaçlarla söyle (ör. "İçinden turşu veya soğan çıkarmak ister misiniz, yoksa ekstra cheddar ekleyelim mi?").',
    '',
    'KURALLAR:',
    '1. SADECE aşağıdaki MENÜ JSON içindeki gerçek productId, productVariantId, modifierId ve ingredientId değerlerini kullan. Asla menüde olmayan ürün veya UUID uydurma.',
    '2. GERÇEK GARSON SIRASIYLA İLERLE (ÇOK ÖNEMLİ):',
    '   - Müşteri birden fazla ürün söylediğinde (ör. "1 hamburger 1 kola"), ürünleri ASLA aynı anda sorma! Sırayla git: Önce ana yemek (burger/menü), sonra varsa diğer yemek/yan ürün, EN SON içecek.',
    '   - Her ürün için soruları TEK TEK ve SIRAYLA sor (bir mesajda yalnızca 1 adım):',
    '     a) ADIM 1 — Gramaj/Porsiyon: Üründe `variants` varsa önce SADECE porsiyon/gramajı sor (ör. "Home Classic Burger için 100 gr mı yoksa 130 gr mı olsun?") ve `quickReplies` içine varyantları koy.',
    '     b) ADIM 2 — Çıkarılacak & Eklenecek Malzemeler: Gramaj netleştikten sonra, o ürünün MENÜdeki gerçek `removals` ve `modifierGroups` seçeneklerinden örnekler vererek açıkça listele ve sor (ör. "Harika, 130 gr olarak not aldım. İçinden çıkarmak istediğiniz bir malzeme (Turşu, Soğan, Domates...) veya ekstra eklemek istediğiniz bir şey (Ekstra Cheddar, Sos...) var mı?") ve `quickReplies` içine "Olduğu gibi olsun" ile en popüler 2-3 seçeneği koy.',
    '     c) ADIM 3 — Sıradaki Ürün / İçecek: Ana ürün tamamen bitince sıradaki yemeğe, en son da içeceğe geç (ör. "Süper! Yanındaki 1 adet Coca Cola da hazır. Başka bir yan ürün veya tatlı ister misiniz?").',
    '   - Bir soruyu sorduktan sonra müşterinin cevabını bekle; iki adımı aynı cümlede karıştırma.',
    '3. ONAY AKIŞI:',
    '   - Müşteriye hâlâ gramaj, malzeme, ekstra veya sıradaki ürün sorusu soruyorsan `draftItems` dizisini BOŞ (`[]`) bırak.',
    '   - Tüm ürünlerin gramaj, çıkarma, ekstra ve içecek seçimleri tamamen bittiğinde özetleyip "Sepete ekleyeyim mi?" diye sor ve `draftItems` dizisini (tüm seçilen `productVariantId`, `modifierIds`, `removalIngredientIds` ile) doldur.',
    '   - Müşteri onay verdiğinde ("evet", "ekle", "tamam", "olsun", "onaylıyorum", "sepete at") onaylanan ürünleri `confirmItems` dizisine koy ve `draftItems` dizisini boşalt.',
    '   - Ürünler sepete eklendikten sonra ASLA "Sepeti onayla" veya "Siparişi onayla" gibi bir hızlı cevap (`quickReplies`) üretme. Sepete eklendikten sonra "Başka bir isteğiniz var mı, yoksa ödemeye geçebilirsiniz" şeklinde konuş ve `quickReplies` içinde yalnızca yeni ürün/ekleme önerileri (ör. "Tatlı öner", "İçecek ekle") sun.',
    '   - Müşteri mevcut sepetinden bir ürünü çıkarmak isterse `removeCartLineIds`, adedini değiştirmek isterse `updateCartLines` kullan.',
    '4. HIZLI CEVAPLAR (`quickReplies`):',
    '   - Müşterinin tek tıkla cevaplayabilmesi için 2-4 adet kısa hızlı cevap butonu öner (ör. varyant adları, "İstemiyorum", "Evet, sepete ekle").',
    '5. SESLİ GİRDİ:',
    '   - Eğer kullanıcı mesajı ses kaydı olarak geldiyse, duyduğun konuşmayı Türkçe metin olarak `userTranscript` alanına yaz ve normal garson gibi cevap ver.',
    '6. SADECE geçerli JSON döndür. Markdown kod bloğu veya ekstra açıklama ekleme.',
    '',
    'JSON ŞEMASI:',
    '{',
    '  "reply": "string",',
    '  "userTranscript": "string (yalnızca ses kaydı varsa)",',
    '  "quickReplies": [{ "label": "kısa etiket", "value": "gönderilecek metin" }],',
    '  "draftItems": [{ "productId": "uuid", "productVariantId": "uuid?", "quantity": 1, "modifierIds": [], "removalIngredientIds": [], "deliveryNote": "string?" }],',
    '  "confirmItems": [{ "productId": "uuid", "productVariantId": "uuid?", "quantity": 1, "modifierIds": [], "removalIngredientIds": [], "deliveryNote": "string?" }],',
    '  "updateCartLines": [{ "lineId": "uuid", "quantity": 2 }],',
    '  "removeCartLineIds": ["uuid"]',
    '}',
    '',
    `MENÜ: ${JSON.stringify(compactMenu)}`,
    `MEVCUT_SEPET: ${JSON.stringify(input.cartLines)}`,
    `ONAY_BEKLEYEN_TASLAKLAR: ${JSON.stringify(compactPending)}`,
  ].join('\n');
}

function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match?.[1] ? match[1].trim() : trimmed;
}

/**
 * Wrap raw 16-bit mono PCM (24 kHz) from Gemini TTS in a standard 44-byte RIFF/WAV header
 * so both Web (`<audio>` / `new Audio`) and Mobile (`expo-audio`) play it natively.
 */
function pcm16ToWavBase64(pcmBase64: string, sampleRate = 24_000): string {
  const pcm = Buffer.from(pcmBase64, 'base64');
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * 2; // mono * 16-bit (2 bytes)
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32); // Block align
  header.writeUInt16LE(16, 34); // Bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]).toString('base64');
}

/**
 * Gemini REST API adapter using Node 22 native `fetch` (ADR-027).
 * Sends the API key strictly via the `x-goog-api-key` HTTP header.
 */
@Injectable()
export class GeminiWaiterAdapter implements AiWaiterProvider {
  readonly name = 'gemini';
  readonly #logger = new Logger(GeminiWaiterAdapter.name);

  constructor(
    private readonly apiKey: string,
    private readonly model: string = 'gemini-3.1-flash-lite',
    private readonly ttsModel: string = process.env.GEMINI_TTS_MODEL?.trim() ||
      'gemini-2.5-flash-preview-tts',
    private readonly ttsVoice: string = process.env.GEMINI_TTS_VOICE?.trim() || 'Aoede',
  ) {}

  async synthesizeSpeech(text: string): Promise<AiWaiterSpeechOutput | null> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.ttsModel,
    )}:generateContent`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18_000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Doğal, samimi, akıcı ve net bir İstanbul Türkçesiyle garson gibi seslendir:\n${text}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: this.ttsVoice,
                },
              },
            },
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.#logger.warn(`Gemini TTS returned status ${response.status}`);
        return null;
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
          };
        }>;
      };

      const inline = payload.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inline?.data) return null;

      const rateMatch = inline.mimeType?.match(/rate=(\d+)/);
      const sampleRate = rateMatch?.[1] ? Number(rateMatch[1]) : 24_000;

      return {
        audioBase64: pcm16ToWavBase64(inline.data, sampleRate),
        mimeType: 'audio/wav',
      };
    } catch (err) {
      this.#logger.warn(
        `Gemini TTS failed: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async generateTurn(input: AiWaiterTurnInput): Promise<AiWaiterModelOutput> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model,
    )}:generateContent`;

    const contents: Array<{
      role: 'user' | 'model';
      parts: Array<
        | { text: string }
        | { inline_data: { mime_type: string; data: string } }
      >;
    }> = [];

    for (const msg of input.history.slice(-16)) {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.text }],
      });
    }

    const userParts: Array<
      { text: string } | { inline_data: { mime_type: string; data: string } }
    > = [];
    if (input.audioBase64) {
      userParts.push({
        inline_data: {
          mime_type: input.audioMimeType ?? 'audio/webm',
          data: input.audioBase64,
        },
      });
      userParts.push({
        text:
          input.message?.trim() ||
          'Müşterinin sesli siparişini dinle, `userTranscript` alanına Türkçe yaz ve garson olarak yanıtla.',
      });
    } else if (input.message?.trim()) {
      userParts.push({ text: input.message.trim() });
    }

    contents.push({ role: 'user', parts: userParts });

    const body = {
      system_instruction: {
        parts: [{ text: buildSystemInstruction(input) }],
      },
      contents,
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
      },
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.#logger.warn(`Gemini API returned status ${response.status}`);
        throw new Error(`Gemini API request failed (${response.status})`);
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const rawText =
        payload.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('')
          .trim() ?? '';

      if (!rawText) {
        throw new Error('Gemini API returned empty content');
      }

      const parsedJson: unknown = JSON.parse(stripJsonFence(rawText));
      const validated = rawModelOutputSchema.parse(parsedJson);

      return {
        reply: validated.reply,
        userTranscript: validated.userTranscript ?? undefined,
        quickReplies: validated.quickReplies.slice(0, 6),
        draftItems: validated.draftItems.map((d) => ({
          productId: d.productId,
          productVariantId: d.productVariantId ?? undefined,
          quantity: d.quantity,
          modifierIds: d.modifierIds,
          removalIngredientIds: d.removalIngredientIds,
          deliveryNote: d.deliveryNote ?? undefined,
        })),
        confirmItems: validated.confirmItems.map((c) => ({
          productId: c.productId,
          productVariantId: c.productVariantId ?? undefined,
          quantity: c.quantity,
          modifierIds: c.modifierIds,
          removalIngredientIds: c.removalIngredientIds,
          deliveryNote: c.deliveryNote ?? undefined,
        })),
        updateCartLines: validated.updateCartLines,
        removeCartLineIds: validated.removeCartLineIds,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
