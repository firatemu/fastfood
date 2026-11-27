import { z } from 'zod';

/**
 * Shared contracts for the conversational AI Waiter (ADR-027).
 * Consumed by `@fastfood/api`, `@fastfood/storefront-web`, and `@fastfood/customer-mobile`.
 */

export const aiWaiterMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(2000),
});
export type AiWaiterMessage = z.infer<typeof aiWaiterMessageSchema>;

export const aiWaiterDraftModifierSchema = z.object({
  modifierId: z.string().uuid(),
  name: z.string().min(1),
  priceDeltaMinor: z.string().regex(/^\d+$/),
});
export type AiWaiterDraftModifier = z.infer<typeof aiWaiterDraftModifierSchema>;

export const aiWaiterDraftRemovalSchema = z.object({
  ingredientId: z.string().uuid(),
  name: z.string().min(1),
});
export type AiWaiterDraftRemoval = z.infer<typeof aiWaiterDraftRemovalSchema>;

export const aiWaiterDraftItemSchema = z.object({
  draftId: z.string().min(1).max(64),
  productId: z.string().uuid(),
  productName: z.string().min(1),
  productVariantId: z.string().uuid().optional(),
  variantName: z.string().optional(),
  quantity: z.number().int().min(1).max(50),
  modifiers: z.array(aiWaiterDraftModifierSchema).default([]),
  removals: z.array(aiWaiterDraftRemovalSchema).default([]),
  deliveryNote: z.string().max(256).optional(),
  unitPriceMinor: z.string().regex(/^\d+$/),
  lineTotalMinor: z.string().regex(/^\d+$/),
  currency: z.string().length(3),
});
export type AiWaiterDraftItem = z.infer<typeof aiWaiterDraftItemSchema>;

export const aiWaiterQuickReplySchema = z.object({
  label: z.string().min(1).max(64),
  value: z.string().min(1).max(200),
});
export type AiWaiterQuickReply = z.infer<typeof aiWaiterQuickReplySchema>;

export const aiWaiterAppliedActionSchema = z.object({
  type: z.enum(['ADDED_TO_CART', 'UPDATED_CART_LINE', 'REMOVED_CART_LINE']),
  productName: z.string().min(1),
  quantity: z.number().int().min(1).optional(),
  lineTotalMinor: z.string().regex(/^\d+$/).optional(),
});
export type AiWaiterAppliedAction = z.infer<typeof aiWaiterAppliedActionSchema>;

export const aiWaiterChatRequestSchema = z
  .object({
    message: z.string().trim().max(1000).optional(),
    audioBase64: z.string().min(16).max(4_000_000).optional(),
    audioMimeType: z
      .enum([
        'audio/webm',
        'audio/ogg',
        'audio/mp4',
        'audio/m4a',
        'audio/x-m4a',
        'audio/wav',
        'audio/mpeg',
        'audio/aac',
      ])
      .optional(),
    branchId: z.string().uuid().optional(),
    history: z.array(aiWaiterMessageSchema).max(24).default([]),
    pendingDrafts: z.array(aiWaiterDraftItemSchema).max(10).default([]),
  })
  .refine((v) => Boolean((v.message && v.message.length > 0) || v.audioBase64), {
    message: 'Either message or audioBase64 must be provided.',
  });
export type AiWaiterChatRequest = z.infer<typeof aiWaiterChatRequestSchema>;

export const aiWaiterChatResponseSchema = z.object({
  reply: z.string().min(1),
  userTranscript: z.string().optional(),
  quickReplies: z.array(aiWaiterQuickReplySchema).max(6),
  draftItems: z.array(aiWaiterDraftItemSchema).max(10),
  appliedActions: z.array(aiWaiterAppliedActionSchema),
  cartChanged: z.boolean(),
  cartItemCount: z.number().int().min(0),
  cartSubtotalMinor: z.string().regex(/^\d+$/),
  currency: z.string().length(3),
});
export type AiWaiterChatResponse = z.infer<typeof aiWaiterChatResponseSchema>;

export const aiWaiterConfirmItemSchema = z.object({
  productId: z.string().uuid(),
  productVariantId: z.string().uuid().optional(),
  quantity: z.number().int().min(1).max(50),
  modifierIds: z.array(z.string().uuid()).default([]),
  removalIngredientIds: z.array(z.string().uuid()).default([]),
  deliveryNote: z.string().max(256).optional(),
});
export type AiWaiterConfirmItem = z.infer<typeof aiWaiterConfirmItemSchema>;

export const aiWaiterConfirmRequestSchema = z.object({
  items: z.array(aiWaiterConfirmItemSchema).min(1).max(10),
});
export type AiWaiterConfirmRequest = z.infer<typeof aiWaiterConfirmRequestSchema>;

export const aiWaiterSpeakRequestSchema = z.object({
  text: z.string().trim().min(1).max(600),
});
export type AiWaiterSpeakRequest = z.infer<typeof aiWaiterSpeakRequestSchema>;

export const aiWaiterSpeakResponseSchema = z.object({
  audioBase64: z.string().min(1),
  mimeType: z.enum(['audio/wav', 'audio/mpeg']),
});
export type AiWaiterSpeakResponse = z.infer<typeof aiWaiterSpeakResponseSchema>;
