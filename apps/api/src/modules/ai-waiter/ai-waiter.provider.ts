import type { AiWaiterDraftItem, AiWaiterMessage, AiWaiterQuickReply } from '@fastfood/contracts';

export const AI_WAITER_PROVIDER_TOKEN = Symbol('AI_WAITER_PROVIDER');

export interface AiWaiterMenuVariant {
  id: string;
  name: string;
  priceMinor: string;
}

export interface AiWaiterMenuModifierGroup {
  id: string;
  name: string;
  selectionMin: number;
  selectionMax: number;
  modifiers: Array<{
    id: string;
    name: string;
    priceDeltaMinor: string;
  }>;
}

export interface AiWaiterMenuRemovalOption {
  id: string;
  name: string;
}

export interface AiWaiterMenuProduct {
  id: string;
  name: string;
  categoryName: string;
  description: string | null;
  basePriceMinor: string;
  currency: string;
  spiceLevel: number | null;
  variants: AiWaiterMenuVariant[];
  modifierGroups: AiWaiterMenuModifierGroup[];
  removalOptions: AiWaiterMenuRemovalOption[];
  recommendations: Array<{ id: string; name: string }>;
}

export interface AiWaiterCartLineSummary {
  lineId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceMinor: string;
}

export interface AiWaiterTurnInput {
  message?: string;
  audioBase64?: string;
  audioMimeType?: string;
  history: AiWaiterMessage[];
  pendingDrafts: AiWaiterDraftItem[];
  menu: AiWaiterMenuProduct[];
  cartLines: AiWaiterCartLineSummary[];
}

export interface AiWaiterCandidateItem {
  productId: string;
  productVariantId?: string;
  quantity: number;
  modifierIds: string[];
  removalIngredientIds: string[];
  deliveryNote?: string;
}

export interface AiWaiterModelOutput {
  reply: string;
  userTranscript?: string;
  quickReplies: AiWaiterQuickReply[];
  draftItems: AiWaiterCandidateItem[];
  confirmItems: AiWaiterCandidateItem[];
  updateCartLines: Array<{ lineId: string; quantity: number }>;
  removeCartLineIds: string[];
}

export interface AiWaiterSpeechOutput {
  audioBase64: string;
  mimeType: 'audio/wav' | 'audio/mpeg';
}

export interface AiWaiterProvider {
  readonly name: string;
  generateTurn(input: AiWaiterTurnInput): Promise<AiWaiterModelOutput>;
  synthesizeSpeech?(text: string): Promise<AiWaiterSpeechOutput | null>;
}
