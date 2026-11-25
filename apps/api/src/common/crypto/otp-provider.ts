import { getAppConfig } from '../../bootstrap/app-config.js';

export type OtpProviderName = 'fake' | 'netgsm';

export interface OtpDeliveryInput {
  readonly phoneNormalized: string;
  readonly code: string;
}

export interface OtpDeliveryResult {
  readonly delivered: boolean;
  readonly provider: OtpProviderName;
  readonly jobId?: string;
  readonly retryable?: boolean;
  readonly errorCode?: string;
  readonly retryAfterSeconds?: number;
}

export interface OtpDeliveryProvider {
  readonly name: OtpProviderName;
  sendOtp(input: OtpDeliveryInput): Promise<OtpDeliveryResult>;
}

export class OtpDeliveryError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly retryAfterSeconds: number;

  constructor(
    message: string,
    options: { code: string; retryable?: boolean; retryAfterSeconds?: number },
  ) {
    super(message);
    this.name = 'OtpDeliveryError';
    this.code = options.code;
    this.retryable = options.retryable ?? false;
    this.retryAfterSeconds = options.retryAfterSeconds ?? 0;
  }
}

export class FakeOtpDeliveryProvider implements OtpDeliveryProvider {
  readonly name = 'fake' as const;

  async sendOtp(): Promise<OtpDeliveryResult> {
    return { delivered: true, provider: 'fake' };
  }
}

export interface NetgsmOtpConfig {
  readonly authBaseUrl: string;
  readonly smsBaseUrl: string;
  readonly username: string;
  readonly password: string;
  readonly sender: string;
  readonly appName: string;
  readonly clientType: 'standard' | 'enterprise';
  readonly timeoutMs: number;
}

interface NetgsmTokenState {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly expiresAtMs: number;
}

interface NetgsmTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
}

interface NetgsmOtpResponse {
  jobId?: string;
  code?: string;
  message?: string;
}

const TR_MOBILE_E164 = /^\+905\d{9}$/;
const TOKEN_REFRESH_LEAD_MS = 60_000;
const RETRY_503_DELAY_MS = 250;

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function parseRetryAfterSeconds(header: string | null): number | undefined {
  if (!header) return undefined;
  const parsed = Number.parseInt(header.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function buildOtpText(appName: string, code: string): string {
  // Netgsm SMS API v3 OTP is strictly single-SMS (max 155 chars for alphanumeric sender).
  // Keep ASCII-only text so Netgsm does not need to transliterate characters.
  const safeApp = appName.trim() || 'FastFood';
  return `${safeApp} dogrulama kodunuz: ${code}. Bu kodu kimseyle paylasmayin.`;
}

function configFromAppEnv(): NetgsmOtpConfig {
  const cfg = getAppConfig();
  return {
    authBaseUrl: cfg.NETGSM_AUTH_BASE_URL,
    smsBaseUrl: cfg.NETGSM_SMS_BASE_URL,
    username: cfg.NETGSM_USERNAME,
    password: cfg.NETGSM_PASSWORD,
    sender: cfg.NETGSM_SENDER,
    appName: cfg.NETGSM_APP_NAME,
    clientType: cfg.NETGSM_CLIENT_TYPE,
    timeoutMs: cfg.NETGSM_TIMEOUT_MS,
  };
}

/**
 * Netgsm Authorization API v3 + SMS API v3 OTP delivery adapter.
 *
 * Docs: https://api-docs.netgsm.com.tr/
 * - Auth: `POST {authBaseUrl}/token` (scope: `sms`) & `POST {authBaseUrl}/token/refresh`
 * - OTP:  `POST {smsBaseUrl}/send/otp` (202 Accepted -> `{ jobId }`)
 * - Never logs plaintext OTP codes, passwords, or bearer tokens.
 */
export class NetgsmOtpDeliveryProvider implements OtpDeliveryProvider {
  readonly name = 'netgsm' as const;

  readonly #configLoader: () => NetgsmOtpConfig;
  readonly #fetchImpl: typeof fetch;
  readonly #now: () => number;
  readonly #sleep: (ms: number) => Promise<void>;

  #token: NetgsmTokenState | null = null;
  #inflightToken: Promise<NetgsmTokenState> | null = null;

  constructor(options?: {
    config?: NetgsmOtpConfig;
    fetchImpl?: typeof fetch;
    now?: () => number;
    sleep?: (ms: number) => Promise<void>;
  }) {
    const explicitConfig = options?.config;
    this.#configLoader = explicitConfig ? () => explicitConfig : configFromAppEnv;
    this.#fetchImpl = options?.fetchImpl ?? fetch;
    this.#now = options?.now ?? (() => Date.now());
    this.#sleep = options?.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async sendOtp(input: OtpDeliveryInput): Promise<OtpDeliveryResult> {
    if (!TR_MOBILE_E164.test(input.phoneNormalized)) {
      return {
        delivered: false,
        provider: 'netgsm',
        retryable: false,
        errorCode: 'INVALID_RECIPIENT',
      };
    }

    const cfg = this.#configLoader();
    let accessToken: string;
    try {
      accessToken = await this.#getAccessToken(cfg, false);
    } catch (err) {
      return {
        delivered: false,
        provider: 'netgsm',
        retryable: true,
        errorCode: err instanceof OtpDeliveryError ? err.code : 'AUTH_FAILED',
      };
    }

    const firstAttempt = await this.#postOtp(cfg, accessToken, input);
    if (firstAttempt.kind === 'ok') {
      return {
        delivered: true,
        provider: 'netgsm',
        jobId: firstAttempt.jobId,
      };
    }

    // 401 UNAUTHENTICATED: invalidate cached token, obtain a fresh one, retry once.
    if (firstAttempt.status === 401) {
      this.#token = null;
      try {
        const freshToken = await this.#getAccessToken(cfg, true);
        const retryAuth = await this.#postOtp(cfg, freshToken, input);
        if (retryAuth.kind === 'ok') {
          return { delivered: true, provider: 'netgsm', jobId: retryAuth.jobId };
        }
        return this.#toFailure(retryAuth);
      } catch (err) {
        return {
          delivered: false,
          provider: 'netgsm',
          retryable: true,
          errorCode: err instanceof OtpDeliveryError ? err.code : 'AUTH_FAILED',
        };
      }
    }

    // 503 SERVICE_UNAVAILABLE: Netgsm guarantees nothing was sent; safe to retry once.
    if (firstAttempt.status === 503) {
      await this.#sleep(RETRY_503_DELAY_MS);
      const retry503 = await this.#postOtp(cfg, accessToken, input);
      if (retry503.kind === 'ok') {
        return { delivered: true, provider: 'netgsm', jobId: retry503.jobId };
      }
      return this.#toFailure(retry503);
    }

    return this.#toFailure(firstAttempt);
  }

  #toFailure(res: {
    status: number;
    errorCode: string;
    retryAfterSeconds?: number;
  }): OtpDeliveryResult {
    return {
      delivered: false,
      provider: 'netgsm',
      retryable: res.status === 429 || res.status >= 500 || res.status === 0,
      errorCode: res.errorCode,
      retryAfterSeconds: res.retryAfterSeconds,
    };
  }

  async #postOtp(
    cfg: NetgsmOtpConfig,
    accessToken: string,
    input: OtpDeliveryInput,
  ): Promise<
    | { kind: 'ok'; jobId: string }
    | { kind: 'error'; status: number; errorCode: string; retryAfterSeconds?: number }
  > {
    const url = `${stripTrailingSlash(cfg.smsBaseUrl)}/send/otp`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (cfg.clientType === 'enterprise') {
      headers['x-client'] = 'enterprise';
    }

    let response: Response;
    try {
      response = await this.#fetchImpl(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sender: cfg.sender,
          text: buildOtpText(cfg.appName, input.code),
          recipient: input.phoneNormalized,
          appName: cfg.appName,
        }),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
    } catch {
      return { kind: 'error', status: 0, errorCode: 'NETWORK_ERROR' };
    }

    let payload: NetgsmOtpResponse | null = null;
    try {
      payload = (await response.json()) as NetgsmOtpResponse;
    } catch {
      payload = null;
    }

    if (response.status === 202 && payload?.jobId) {
      return { kind: 'ok', jobId: payload.jobId };
    }

    return {
      kind: 'error',
      status: response.status,
      errorCode: payload?.code ?? `HTTP_${response.status}`,
      retryAfterSeconds: parseRetryAfterSeconds(response.headers.get('retry-after')),
    };
  }

  async #getAccessToken(cfg: NetgsmOtpConfig, forceFresh: boolean): Promise<string> {
    const now = this.#now();
    if (!forceFresh && this.#token && this.#token.expiresAtMs - now > TOKEN_REFRESH_LEAD_MS) {
      return this.#token.accessToken;
    }

    if (!this.#inflightToken) {
      const existingRefresh = !forceFresh ? this.#token?.refreshToken : undefined;
      this.#inflightToken = this.#obtainOrRefreshToken(cfg, existingRefresh).finally(() => {
        this.#inflightToken = null;
      });
    }

    const next = await this.#inflightToken;
    this.#token = next;
    return next.accessToken;
  }

  async #obtainOrRefreshToken(
    cfg: NetgsmOtpConfig,
    refreshToken?: string,
  ): Promise<NetgsmTokenState> {
    if (refreshToken) {
      const refreshed = await this.#requestToken(
        `${stripTrailingSlash(cfg.authBaseUrl)}/token/refresh`,
        { refresh_token: refreshToken },
        cfg.timeoutMs,
      );
      if (refreshed) {
        return refreshed;
      }
    }

    const fresh = await this.#requestToken(
      `${stripTrailingSlash(cfg.authBaseUrl)}/token`,
      {
        username: cfg.username,
        password: cfg.password,
        scope: 'sms',
      },
      cfg.timeoutMs,
    );
    if (!fresh) {
      throw new OtpDeliveryError('Netgsm authorization failed.', {
        code: 'NETGSM_AUTH_FAILED',
        retryable: true,
      });
    }
    return fresh;
  }

  async #requestToken(
    url: string,
    body: Record<string, string>,
    timeoutMs: number,
  ): Promise<NetgsmTokenState | null> {
    let response: Response;
    try {
      response = await this.#fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      return null;
    }

    if (!response.ok) {
      return null;
    }

    const json = (await response.json()) as NetgsmTokenResponse;
    if (!json.access_token || !json.refresh_token) {
      return null;
    }
    const expiresInSeconds =
      typeof json.expires_in === 'number' && json.expires_in > 0 ? json.expires_in : 3600;
    return {
      accessToken: json.access_token,
      refreshToken: json.refresh_token,
      expiresAtMs: this.#now() + expiresInSeconds * 1000,
    };
  }
}

export function createDefaultOtpDeliveryProvider(): OtpDeliveryProvider {
  const cfg = getAppConfig();
  if (cfg.OTP_PROVIDER === 'netgsm' || cfg.OTP_PROVIDER === 'live') {
    return new NetgsmOtpDeliveryProvider();
  }
  return new FakeOtpDeliveryProvider();
}
