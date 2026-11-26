import {
  aiWaiterChatResponseSchema,
  aiWaiterSpeakResponseSchema,
  type AiWaiterChatRequest,
  type AiWaiterChatResponse,
  type AiWaiterConfirmItem,
  type AiWaiterSpeakResponse,
} from '@fastfood/contracts';
import { z } from 'zod';

import { getApiClient } from './api';
import { fetchCart } from './cart';

const aiWaiterEnvelopeSchema = z.object({
  data: aiWaiterChatResponseSchema,
});

const aiWaiterSpeakEnvelopeSchema = z.object({
  data: aiWaiterSpeakResponseSchema,
});

export async function sendAiWaiterChat(
  input: AiWaiterChatRequest,
): Promise<AiWaiterChatResponse> {
  const res = await getApiClient().request({
    method: 'POST',
    path: '/storefront/ai-waiter/chat',
    body: input,
    schema: aiWaiterEnvelopeSchema,
  });
  if (res.data.cartChanged) {
    void fetchCart().catch(() => undefined);
  }
  return res.data;
}

export async function confirmAiWaiterDrafts(
  items: AiWaiterConfirmItem[],
  branchId?: string,
): Promise<AiWaiterChatResponse> {
  const res = await getApiClient().request({
    method: 'POST',
    path: '/storefront/ai-waiter/confirm',
    body: { items, branchId },
    schema: aiWaiterEnvelopeSchema,
  });
  if (res.data.cartChanged) {
    void fetchCart().catch(() => undefined);
  }
  return res.data;
}

export async function speakAiWaiterText(text: string): Promise<AiWaiterSpeakResponse | null> {
  try {
    const res = await getApiClient().request({
      method: 'POST',
      path: '/storefront/ai-waiter/speak',
      body: { text },
      schema: aiWaiterSpeakEnvelopeSchema,
    });
    return res.data;
  } catch {
    return null;
  }
}
