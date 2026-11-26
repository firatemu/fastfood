import {
  aiWaiterChatResponseSchema,
  aiWaiterSpeakResponseSchema,
  type AiWaiterChatRequest,
  type AiWaiterChatResponse,
  type AiWaiterConfirmItem,
  type AiWaiterSpeakResponse,
} from '@fastfood/contracts';
import { z } from 'zod';

import { createStorefrontClient, sessionHeaders } from '../api';
import { notifyCartChanged } from '../cart-events';

const aiWaiterEnvelopeSchema = z.object({
  data: aiWaiterChatResponseSchema,
});

const aiWaiterSpeakEnvelopeSchema = z.object({
  data: aiWaiterSpeakResponseSchema,
});

export async function sendAiWaiterChat(
  input: AiWaiterChatRequest,
): Promise<AiWaiterChatResponse> {
  const client = createStorefrontClient();
  const res = await client.request({
    method: 'POST',
    path: 'storefront/ai-waiter/chat',
    headers: sessionHeaders(),
    body: input,
    schema: aiWaiterEnvelopeSchema,
  });
  if (res.data.cartChanged) {
    notifyCartChanged();
  }
  return res.data;
}

export async function confirmAiWaiterDrafts(
  items: AiWaiterConfirmItem[],
  branchId?: string,
): Promise<AiWaiterChatResponse> {
  const client = createStorefrontClient();
  const res = await client.request({
    method: 'POST',
    path: 'storefront/ai-waiter/confirm',
    headers: sessionHeaders(),
    body: { items, branchId },
    schema: aiWaiterEnvelopeSchema,
  });
  if (res.data.cartChanged) {
    notifyCartChanged();
  }
  return res.data;
}

export async function speakAiWaiterText(text: string): Promise<AiWaiterSpeakResponse | null> {
  try {
    const client = createStorefrontClient();
    const res = await client.request({
      method: 'POST',
      path: 'storefront/ai-waiter/speak',
      headers: sessionHeaders(),
      body: { text },
      schema: aiWaiterSpeakEnvelopeSchema,
    });
    return res.data;
  } catch {
    return null;
  }
}
