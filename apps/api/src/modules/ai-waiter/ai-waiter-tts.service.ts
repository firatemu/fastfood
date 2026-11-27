import { Injectable, Logger } from '@nestjs/common';

import type { AiWaiterSpeechOutput } from './ai-waiter.provider.js';
import { normalizeTurkishForSpeech, splitSpeechChunks } from './speech-normalizer.js';

interface CacheEntry {
  expiresAt: number;
  value: AiWaiterSpeechOutput;
}

const CACHE_MAX_ENTRIES = 256;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const GEMINI_TTS_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes after a 429

/**
 * Multi-provider fluent Turkish TTS service with speech normalization and LRU cache.
 *
 * Provider priority (all zero-dependency via Node native `fetch`):
 *   1. ElevenLabs (`ELEVENLABS_API_KEY`, `eleven_flash_v2_5`) — studio-grade Turkish
 *   2. Azure Neural Speech (`AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION`, `tr-TR-EmelNeural`)
 *   3. Gemini Native TTS (`GEMINI_API_KEY`, skipped temporarily when rate-limited 429)
 *   4. Google Turkish TTS (`tl=tr`, chunked MP3) — clean, fast (~200ms), no robotic browser fallback
 */
@Injectable()
export class AiWaiterTtsService {
  readonly #logger = new Logger(AiWaiterTtsService.name);
  readonly #cache = new Map<string, CacheEntry>();
  #geminiCooldownUntil = 0;

  async synthesize(
    rawText: string,
    geminiSynthesizer?: (spokenText: string) => Promise<AiWaiterSpeechOutput | null>,
  ): Promise<AiWaiterSpeechOutput | null> {
    const spokenText = normalizeTurkishForSpeech(rawText);
    if (!spokenText) return null;

    const cached = this.#getCached(spokenText);
    if (cached) return cached;

    const result =
      (await this.#tryElevenLabs(spokenText)) ??
      (await this.#tryAzureNeural(spokenText)) ??
      (await this.#tryGemini(spokenText, geminiSynthesizer)) ??
      (await this.#tryGoogleTurkish(spokenText));

    if (result) {
      this.#setCached(spokenText, result);
    }
    return result;
  }

  async #tryElevenLabs(text: string): Promise<AiWaiterSpeechOutput | null> {
    const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (!apiKey) return null;

    const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || 'EXAVITQu4vr4xnSDxMaL'; // Sarah (warm multilingual)
    const modelId = process.env.ELEVENLABS_MODEL_ID?.trim() || 'eleven_flash_v2_5';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);

    try {
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': apiKey,
          },
          body: JSON.stringify({
            text,
            model_id: modelId,
            language_code: 'tr',
            voice_settings: {
              stability: 0.45,
              similarity_boost: 0.78,
              style: 0.35,
              use_speaker_boost: true,
            },
          }),
          signal: controller.signal,
        },
      );
      if (!res.ok) {
        this.#logger.warn(`ElevenLabs TTS returned status ${res.status}`);
        return null;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 128) return null;
      return { audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg' };
    } catch (err) {
      this.#logger.warn(`ElevenLabs TTS failed: ${err instanceof Error ? err.message : 'unknown'}`);
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async #tryAzureNeural(text: string): Promise<AiWaiterSpeechOutput | null> {
    const key = process.env.AZURE_SPEECH_KEY?.trim();
    const region = process.env.AZURE_SPEECH_REGION?.trim();
    if (!key || !region) return null;

    const voice = process.env.AZURE_SPEECH_VOICE?.trim() || 'tr-TR-EmelNeural';
    const escaped = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const ssml = `<speak version='1.0' xml:lang='tr-TR'><voice name='${voice}'><prosody rate='+4%'>${escaped}</prosody></voice></speak>`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(
        `https://${encodeURIComponent(region)}.tts.speech.microsoft.com/cognitiveservices/v1`,
        {
          method: 'POST',
          headers: {
            'Ocp-Apim-Subscription-Key': key,
            'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
            'User-Agent': 'fastfood-ai-waiter',
          },
          body: ssml,
          signal: controller.signal,
        },
      );
      if (!res.ok) {
        this.#logger.warn(`Azure Speech TTS returned status ${res.status}`);
        return null;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 128) return null;
      return { audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg' };
    } catch (err) {
      this.#logger.warn(`Azure Speech TTS failed: ${err instanceof Error ? err.message : 'unknown'}`);
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async #tryGemini(
    text: string,
    synthesizer?: (spokenText: string) => Promise<AiWaiterSpeechOutput | null>,
  ): Promise<AiWaiterSpeechOutput | null> {
    if (!synthesizer || Date.now() < this.#geminiCooldownUntil) {
      return null;
    }
    const output = await synthesizer(text);
    if (!output) {
      this.#geminiCooldownUntil = Date.now() + GEMINI_TTS_COOLDOWN_MS;
      return null;
    }
    return output;
  }

  async #tryGoogleTurkish(text: string): Promise<AiWaiterSpeechOutput | null> {
    const chunks = splitSpeechChunks(text, 175);
    if (chunks.length === 0) return null;

    const buffers: Buffer[] = [];
    for (const chunk of chunks.slice(0, 6)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8_000);
      try {
        const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=tr&client=tw-ob&q=${encodeURIComponent(
          chunk,
        )}`;
        const res = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0',
          },
          signal: controller.signal,
        });
        if (!res.ok) {
          this.#logger.warn(`Google Turkish TTS returned status ${res.status}`);
          return null;
        }
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 0) buffers.push(buf);
      } catch (err) {
        this.#logger.warn(
          `Google Turkish TTS failed: ${err instanceof Error ? err.message : 'unknown'}`,
        );
        return null;
      } finally {
        clearTimeout(timeout);
      }
    }

    if (buffers.length === 0) return null;
    return {
      audioBase64: Buffer.concat(buffers).toString('base64'),
      mimeType: 'audio/mpeg',
    };
  }

  #getCached(key: string): AiWaiterSpeechOutput | null {
    const hit = this.#cache.get(key);
    if (!hit) return null;
    if (hit.expiresAt < Date.now()) {
      this.#cache.delete(key);
      return null;
    }
    // Refresh LRU order.
    this.#cache.delete(key);
    this.#cache.set(key, hit);
    return hit.value;
  }

  #setCached(key: string, value: AiWaiterSpeechOutput): void {
    if (this.#cache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = this.#cache.keys().next().value;
      if (oldestKey) this.#cache.delete(oldestKey);
    }
    this.#cache.set(key, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      value,
    });
  }
}
