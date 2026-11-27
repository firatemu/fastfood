import { Module } from '@nestjs/common';

import { CustomerAuthModule } from '../auth/customer/customer-auth.module.js';
import { CartApiModule } from '../cart/cart-api.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';

import { AiWaiterTtsService } from './ai-waiter-tts.service.js';
import { AiWaiterController } from './ai-waiter.controller.js';
import { AI_WAITER_PROVIDER_TOKEN, type AiWaiterProvider } from './ai-waiter.provider.js';
import { AiWaiterService } from './ai-waiter.service.js';
import { FakeWaiterAdapter } from './fake-waiter.adapter.js';
import { GeminiWaiterAdapter } from './gemini-waiter.adapter.js';

function createAiWaiterProvider(): AiWaiterProvider {
  const mode = (process.env.AI_WAITER_PROVIDER ?? 'fake').toLowerCase();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite';

  if (mode === 'gemini' && apiKey && process.env.NODE_ENV !== 'test') {
    return new GeminiWaiterAdapter(apiKey, model);
  }
  return new FakeWaiterAdapter();
}

@Module({
  imports: [CatalogModule, CartApiModule, CustomerAuthModule],
  controllers: [AiWaiterController],
  providers: [
    {
      provide: AI_WAITER_PROVIDER_TOKEN,
      useFactory: createAiWaiterProvider,
    },
    AiWaiterTtsService,
    AiWaiterService,
  ],
  exports: [AiWaiterService],
})
export class AiWaiterModule {}
