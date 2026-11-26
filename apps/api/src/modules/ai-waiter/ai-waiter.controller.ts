import {
  aiWaiterChatRequestSchema,
  aiWaiterConfirmRequestSchema,
  aiWaiterSpeakRequestSchema,
  ErrorCodes,
} from '@fastfood/contracts';
import { safeValidate } from '@fastfood/validation';
import { Body, Controller, HttpCode, Inject, Injectable, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { CustomerAuthService } from '../auth/customer/customer-auth.service.js';
import { resolveStorefrontPrincipal } from '../auth/customer/request-identity.js';

import { AiWaiterService } from './ai-waiter.service.js';

const REQUEST_ID = '01900000-0000-7000-8000-000000000099';

const confirmBodySchema = aiWaiterConfirmRequestSchema.extend({
  branchId: z.string().uuid().optional(),
});

@Injectable()
@Controller({ path: 'storefront/ai-waiter' })
export class AiWaiterController {
  constructor(
    @Inject(AiWaiterService) private readonly aiWaiterService: AiWaiterService,
    @Inject(CustomerAuthService) private readonly customerAuth: CustomerAuthService,
  ) {}

  @Post('chat')
  @HttpCode(200)
  async chat(@Req() req: FastifyRequest, @Body() body: unknown): Promise<unknown> {
    const principal = await resolveStorefrontPrincipal(req, this.customerAuth);
    if (!principal.userId && !principal.guestSessionId) {
      return {
        error: {
          code: ErrorCodes.AUTH_UNAUTHENTICATED,
          message: 'Customer session or X-Session-Id header is required.',
          requestId: REQUEST_ID,
        },
      };
    }

    const parsed = safeValidate(aiWaiterChatRequestSchema, body);
    if (!parsed.ok) {
      return {
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'One or more fields are invalid.',
          details: { fields: parsed.issues },
          requestId: REQUEST_ID,
        },
      };
    }

    const data = await this.aiWaiterService.chat(principal, parsed.data);
    return {
      data,
      meta: { requestId: REQUEST_ID },
    };
  }

  @Post('confirm')
  @HttpCode(200)
  async confirm(@Req() req: FastifyRequest, @Body() body: unknown): Promise<unknown> {
    const principal = await resolveStorefrontPrincipal(req, this.customerAuth);
    if (!principal.userId && !principal.guestSessionId) {
      return {
        error: {
          code: ErrorCodes.AUTH_UNAUTHENTICATED,
          message: 'Customer session or X-Session-Id header is required.',
          requestId: REQUEST_ID,
        },
      };
    }

    const parsed = safeValidate(confirmBodySchema, body);
    if (!parsed.ok) {
      return {
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'One or more fields are invalid.',
          details: { fields: parsed.issues },
          requestId: REQUEST_ID,
        },
      };
    }

    const data = await this.aiWaiterService.confirmDrafts(
      principal,
      parsed.data.items,
      parsed.data.branchId,
    );
    return {
      data,
      meta: { requestId: REQUEST_ID },
    };
  }

  @Post('speak')
  @HttpCode(200)
  async speak(@Req() req: FastifyRequest, @Body() body: unknown): Promise<unknown> {
    const principal = await resolveStorefrontPrincipal(req, this.customerAuth);
    if (!principal.userId && !principal.guestSessionId) {
      return {
        error: {
          code: ErrorCodes.AUTH_UNAUTHENTICATED,
          message: 'Customer session or X-Session-Id header is required.',
          requestId: REQUEST_ID,
        },
      };
    }

    const parsed = safeValidate(aiWaiterSpeakRequestSchema, body);
    if (!parsed.ok) {
      return {
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'One or more fields are invalid.',
          details: { fields: parsed.issues },
          requestId: REQUEST_ID,
        },
      };
    }

    const speech = await this.aiWaiterService.speak(principal, parsed.data.text);
    if (!speech) {
      return {
        error: {
          code: ErrorCodes.INTERNAL_ERROR,
          message: 'Speech synthesis is currently unavailable.',
          requestId: REQUEST_ID,
        },
      };
    }

    return {
      data: speech,
      meta: { requestId: REQUEST_ID },
    };
  }
}
