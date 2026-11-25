/**
 * Unit tests for Netgsm SMS API v3 + Authorization API v3 OTP adapter
 * and server config validation.
 */
process.env['NODE_ENV'] ??= 'test';
process.env['API_DEV_SECRET'] ??= 'test-secret-must-be-long-enough';
process.env['DATABASE_URL'] ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env['REDIS_URL'] ??= 'redis://127.0.0.1:6379';
process.env['S3_ENDPOINT'] ??= 'http://127.0.0.1:9000';
process.env['S3_BUCKET'] ??= 'test';
process.env['S3_ACCESS_KEY'] ??= 'test';
process.env['S3_SECRET_KEY'] ??= 'test';
process.env['IYZICO_BASE_URL'] ??= 'https://sandbox-api.iyzipay.com';
process.env['IYZICO_API_KEY'] ??= 'test';
process.env['IYZICO_SECRET_KEY'] ??= 'test';
process.env['JWT_ISSUER'] ??= 'fastfood';
process.env['JWT_AUDIENCE'] ??= 'fastfood-api';
process.env['OTP_HMAC_PEPPER'] ??= 'unit-test-otp-pepper';

import { loadServerEnv } from '@fastfood/config';
import { describe, expect, it, vi } from 'vitest';

import {
  NetgsmOtpDeliveryProvider,
  testFastPasswordHasher,
  type NetgsmOtpConfig,
} from '../../src/common/crypto/index.js';
import { CustomerAuthService } from '../../src/modules/auth/customer/customer-auth.service.js';

const SANDBOX_CFG: NetgsmOtpConfig = {
  authBaseUrl: 'https://ext-sandbox.netgsm.com.tr/auth/v3',
  smsBaseUrl: 'https://ext-sandbox.netgsm.com.tr/sms/v3',
  username: '8500000000',
  password: 'password001',
  sender: 'TESTHEADER',
  appName: 'FastFood',
  clientType: 'standard',
  timeoutMs: 5_000,
};

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('NetgsmOtpDeliveryProvider (API v3)', () => {
  it('fetches Bearer token, caches it, and sends OTP to /send/otp', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/auth/v3/token')) {
        const body = JSON.parse(String(init?.body)) as Record<string, string>;
        expect(body).toEqual({ username: '8500000000', password: 'password001', scope: 'sms' });
        return jsonResponse({
          access_token: 'jwt-token-1',
          token_type: 'Bearer',
          expires_in: 86400,
          refresh_token: 'ref-uuid-1',
          scope: 'sms',
        });
      }
      if (url.endsWith('/sms/v3/send/otp')) {
        const headers = init?.headers as Record<string, string>;
        expect(headers['Authorization']).toBe('Bearer jwt-token-1');
        expect(headers['x-client']).toBeUndefined();
        const body = JSON.parse(String(init?.body)) as Record<string, string>;
        expect(body.sender).toBe('TESTHEADER');
        expect(body.recipient).toBe('+905551234567');
        expect(body.text).toMatch(/\d{6}/);
        expect(body.text.length).toBeLessThanOrEqual(155);
        return jsonResponse({ jobId: 'job-001' }, 202);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const provider = new NetgsmOtpDeliveryProvider({
      config: SANDBOX_CFG,
      fetchImpl: fetchMock,
      sleep: async () => undefined,
    });

    const first = await provider.sendOtp({ phoneNormalized: '+905551234567', code: '123456' });
    const second = await provider.sendOtp({ phoneNormalized: '+905551234567', code: '654321' });

    expect(first).toEqual({ delivered: true, provider: 'netgsm', jobId: 'job-001' });
    expect(second).toEqual({ delivered: true, provider: 'netgsm', jobId: 'job-001' });
    // Token endpoint called only once; /send/otp called twice.
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('refreshes token before expiry via /token/refresh', async () => {
    let clock = 1_000_000;
    const urls: string[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.endsWith('/auth/v3/token')) {
        return jsonResponse({
          access_token: 'jwt-1',
          refresh_token: 'ref-1',
          expires_in: 120,
        });
      }
      if (url.endsWith('/auth/v3/token/refresh')) {
        return jsonResponse({
          access_token: 'jwt-2',
          refresh_token: 'ref-2',
          expires_in: 120,
        });
      }
      return jsonResponse({ jobId: 'job-ref' }, 202);
    });

    const provider = new NetgsmOtpDeliveryProvider({
      config: SANDBOX_CFG,
      fetchImpl: fetchMock,
      now: () => clock,
      sleep: async () => undefined,
    });

    await provider.sendOtp({ phoneNormalized: '+905551234567', code: '111111' });
    // Advance clock to within the 60s refresh lead window.
    clock += 70_000;
    await provider.sendOtp({ phoneNormalized: '+905551234567', code: '222222' });

    expect(urls).toEqual([
      'https://ext-sandbox.netgsm.com.tr/auth/v3/token',
      'https://ext-sandbox.netgsm.com.tr/sms/v3/send/otp',
      'https://ext-sandbox.netgsm.com.tr/auth/v3/token/refresh',
      'https://ext-sandbox.netgsm.com.tr/sms/v3/send/otp',
    ]);
  });

  it('retries once with a fresh token on 401 UNAUTHENTICATED and retries once on 503', async () => {
    let otpCalls = 0;
    let tokenCalls = 0;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/v3/token')) {
        tokenCalls += 1;
        return jsonResponse({
          access_token: `jwt-${tokenCalls}`,
          refresh_token: `ref-${tokenCalls}`,
          expires_in: 86400,
        });
      }
      otpCalls += 1;
      if (otpCalls === 1) {
        return jsonResponse({ code: 'UNAUTHENTICATED', message: 'invalid or expired token' }, 401);
      }
      if (otpCalls === 2) {
        return jsonResponse({ jobId: 'job-after-401' }, 202);
      }
      if (otpCalls === 3) {
        return jsonResponse({ code: 'SERVICE_UNAVAILABLE', message: 'try later' }, 503);
      }
      return jsonResponse({ jobId: 'job-after-503' }, 202);
    });

    const provider = new NetgsmOtpDeliveryProvider({
      config: SANDBOX_CFG,
      fetchImpl: fetchMock,
      sleep: async () => undefined,
    });

    const r1 = await provider.sendOtp({ phoneNormalized: '+905551234567', code: '111111' });
    expect(r1).toEqual({ delivered: true, provider: 'netgsm', jobId: 'job-after-401' });

    const r2 = await provider.sendOtp({ phoneNormalized: '+905551234567', code: '222222' });
    expect(r2).toEqual({ delivered: true, provider: 'netgsm', jobId: 'job-after-503' });
    expect(tokenCalls).toBe(2);
  });

  it('sends x-client: enterprise header when configured and parses 429 Retry-After', async () => {
    let seenEnterpriseHeader: string | undefined;
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/auth/v3/token')) {
        return jsonResponse({ access_token: 'jwt-ent', refresh_token: 'ref-ent', expires_in: 3600 });
      }
      seenEnterpriseHeader = (init?.headers as Record<string, string>)['x-client'];
      return jsonResponse({ code: 'RATE_LIMITED', message: 'limit' }, 429, { 'Retry-After': '45' });
    });

    const provider = new NetgsmOtpDeliveryProvider({
      config: { ...SANDBOX_CFG, clientType: 'enterprise' },
      fetchImpl: fetchMock,
      sleep: async () => undefined,
    });

    const res = await provider.sendOtp({ phoneNormalized: '+905551234567', code: '123456' });
    expect(seenEnterpriseHeader).toBe('enterprise');
    expect(res).toEqual({
      delivered: false,
      provider: 'netgsm',
      retryable: true,
      errorCode: 'RATE_LIMITED',
      retryAfterSeconds: 45,
    });
  });

  it('rejects non-Turkish-mobile recipients locally without calling Netgsm', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const provider = new NetgsmOtpDeliveryProvider({
      config: SANDBOX_CFG,
      fetchImpl: fetchMock,
    });

    const res = await provider.sendOtp({ phoneNormalized: '+4915112345678', code: '123456' });
    expect(res).toEqual({
      delivered: false,
      provider: 'netgsm',
      retryable: false,
      errorCode: 'INVALID_RECIPIENT',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('CustomerAuthService with NetgsmOtpDeliveryProvider', () => {
  it('returns OTP_DELIVERY_FAILED when provider fails and succeeds once delivery works', async () => {
    const svc = new CustomerAuthService();
    svc.useTestHasher(testFastPasswordHasher);

    let shouldFail = true;
    svc.useTestOtpProvider({
      name: 'netgsm',
      async sendOtp() {
        if (shouldFail) {
          return {
            delivered: false,
            provider: 'netgsm',
            retryable: true,
            errorCode: 'SERVICE_UNAVAILABLE',
            retryAfterSeconds: 10,
          };
        }
        return { delivered: true, provider: 'netgsm', jobId: 'job-ok' };
      },
    });

    const phone = '+905559990001';
    const failed = await svc.requestOtp(phone);
    expect(failed.ok).toBe(false);
    if (!failed.ok) {
      expect(failed.reason).toBe('OTP_DELIVERY_FAILED');
      expect(failed.retryAfterSeconds).toBe(10);
    }

    // Cooldown was not consumed on failed delivery, so immediate retry works.
    shouldFail = false;
    const ok = await svc.requestOtp(phone);
    expect(ok.ok).toBe(true);
    const verified = await svc.verifyOtp(phone, '000000');
    expect(verified.ok).toBe(true);
  });
});

describe('Netgsm serverEnvSchema validation', () => {
  const baseEnv: Record<string, string> = {
    NODE_ENV: 'development',
    API_DEV_SECRET: 'test-secret-must-be-long-enough',
    DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    S3_ENDPOINT: 'http://127.0.0.1:9000',
    S3_BUCKET: 'test',
    S3_ACCESS_KEY: 'test',
    S3_SECRET_KEY: 'test',
    IYZICO_BASE_URL: 'https://sandbox-api.iyzipay.com',
    IYZICO_API_KEY: 'test',
    IYZICO_SECRET_KEY: 'test',
    JWT_ISSUER: 'fastfood',
    JWT_AUDIENCE: 'fastfood-api',
  };

  it('requires NETGSM credentials when OTP_PROVIDER=netgsm', () => {
    expect(() =>
      loadServerEnv({
        ...baseEnv,
        OTP_PROVIDER: 'netgsm',
      }),
    ).toThrow(/NETGSM_USERNAME/);
  });

  it('rejects live Netgsm URLs when NETGSM_USE_SANDBOX=true', () => {
    expect(() =>
      loadServerEnv({
        ...baseEnv,
        OTP_PROVIDER: 'netgsm',
        NETGSM_USE_SANDBOX: 'true',
        NETGSM_AUTH_BASE_URL: 'https://ext-api.netgsm.com.tr/auth/v3',
        NETGSM_SMS_BASE_URL: 'https://ext-sandbox.netgsm.com.tr/sms/v3',
        NETGSM_USERNAME: '8500000000',
        NETGSM_PASSWORD: 'password001',
        NETGSM_SENDER: 'TESTHEADER',
      }),
    ).toThrow(/NETGSM_AUTH_BASE_URL/);
  });

  it('accepts valid Netgsm Sandbox configuration', () => {
    const parsed = loadServerEnv({
      ...baseEnv,
      OTP_PROVIDER: 'netgsm',
      NETGSM_USE_SANDBOX: 'true',
      NETGSM_USERNAME: '8500000000',
      NETGSM_PASSWORD: 'password001',
      NETGSM_SENDER: 'TESTHEADER',
    });
    expect(parsed.OTP_PROVIDER).toBe('netgsm');
    expect(parsed.NETGSM_AUTH_BASE_URL).toBe('https://ext-sandbox.netgsm.com.tr/auth/v3');
    expect(parsed.NETGSM_SMS_BASE_URL).toBe('https://ext-sandbox.netgsm.com.tr/sms/v3');
  });
});
