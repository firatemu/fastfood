'use client';

import type {
  AiWaiterAppliedAction,
  AiWaiterDraftItem,
  AiWaiterMessage,
  AiWaiterQuickReply,
} from '@fastfood/contracts';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { errorMessage } from '../../lib/load-state';
import { formatPriceMinor } from '../../lib/money';
import {
  confirmAiWaiterDrafts,
  sendAiWaiterChat,
  speakAiWaiterText,
} from '../../lib/storefront/ai-waiter';

import { MaterialIcon } from './material-icon';
import { useStorefrontChrome } from './storefront-chrome';

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  appliedActions?: AiWaiterAppliedAction[];
}

const WELCOME_MESSAGE: UiMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Merhaba! Ben BURGER HOME AI Garsonunuz. İstediğiniz menüyü yazabilir veya mikrofona basıp söyleyebilirsiniz; gramaj, malzeme ve içecek seçimlerinizi birlikte ayarlayıp sepetinize ekleyelim.',
};

const INITIAL_QUICK_REPLIES: AiWaiterQuickReply[] = [
  { label: 'En popüler menü', value: 'En çok tercih edilen menü hangisi?' },
  { label: 'Acılı burger öner', value: 'Acılı güzel bir burger menü önerir misin?' },
  { label: '1 Fire Menü + Kola', value: '1 adet fire menü yanında 1 adet kola istiyorum' },
];

const CHECKOUT_PROMPT_RE = /(ödemeye geç|ödeme sayfası|ödemeye geçebilir|başka bir isteğiniz var mı)/i;
const CHECKOUT_CHIP_RE = /^(ödemeye geç|ödemeye geçelim|ödeme yap|ödeme)/i;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Ses verisi okunamadı.'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedAudioMime(): 'audio/webm' | 'audio/ogg' | 'audio/mp4' {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) return 'audio/webm';
  if (MediaRecorder.isTypeSupported('audio/webm')) return 'audio/webm';
  if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) return 'audio/ogg';
  if (MediaRecorder.isTypeSupported('audio/mp4')) return 'audio/mp4';
  return 'audio/webm';
}

export function AiWaiterWidget() {
  const router = useRouter();
  const { branchId, cartCount, refreshCart } = useStorefrontChrome();
  const [open, setOpen] = useState(false);
  const [showOrderPanel, setShowOrderPanel] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([WELCOME_MESSAGE]);
  const [quickReplies, setQuickReplies] = useState<AiWaiterQuickReply[]>(INITIAL_QUICK_REPLIES);
  const [pendingDrafts, setPendingDrafts] = useState<AiWaiterDraftItem[]>([]);
  const [addedHistory, setAddedHistory] = useState<AiWaiterAppliedAction[]>([]);
  const [cartSummary, setCartSummary] = useState<{
    count: number;
    subtotalMinor: string;
    currency: string;
  }>({ count: 0, subtotalMinor: '0', currency: 'TRY' });
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [recording, setRecording] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakSeqRef = useRef(0);

  const stopAudioPlayback = useCallback(() => {
    speakSeqRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const goToCheckout = useCallback(() => {
    stopAudioPlayback();
    setShowOrderPanel(false);
    setOpen(false);
    router.push('/checkout');
  }, [router, stopAudioPlayback]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, pendingDrafts, open, sending]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      stopAudioPlayback();
    };
  }, [stopAudioPlayback]);

  const speakText = useCallback(
    (text: string) => {
      if (!voiceReplyEnabled) return;
      stopAudioPlayback();
      const seq = speakSeqRef.current;

      void (async () => {
        const speech = await speakAiWaiterText(text);
        if (seq !== speakSeqRef.current) return;

        if (speech?.audioBase64) {
          try {
            const audio = new Audio(`data:${speech.mimeType};base64,${speech.audioBase64}`);
            audioRef.current = audio;
            await audio.play();
            return;
          } catch {
            // Fall through to browser Turkish TTS if autoplay is blocked.
          }
        }

        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            const voices = window.speechSynthesis.getVoices();
            const trVoice = voices.find((v) => v.lang.toLowerCase().startsWith('tr'));
            if (!trVoice) return;
            const utter = new SpeechSynthesisUtterance(text);
            utter.voice = trVoice;
            utter.lang = trVoice.lang;
            utter.rate = 1.0;
            window.speechSynthesis.speak(utter);
          } catch {
            // Ignore browser TTS unavailability.
          }
        }
      })();
    },
    [stopAudioPlayback, voiceReplyEnabled],
  );

  const buildHistory = useCallback(
    (list: UiMessage[]): AiWaiterMessage[] =>
      list
        .filter((m) => m.id !== 'welcome')
        .slice(-16)
        .map((m) => ({ role: m.role, text: m.text })),
    [],
  );

  const handleSendText = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || sending) return;

      const userMsg: UiMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      const nextMessages = [...messages, userMsg];
      setMessages(nextMessages);
      setInputText('');
      setErrorText(null);
      setSending(true);

      try {
        const res = await sendAiWaiterChat({
          message: trimmed,
          branchId: branchId ?? undefined,
          history: buildHistory(messages),
          pendingDrafts,
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.reply,
            appliedActions: res.appliedActions,
          },
        ]);
        setQuickReplies(res.quickReplies);
        setPendingDrafts(res.draftItems);
        setCartSummary({
          count: res.cartItemCount,
          subtotalMinor: res.cartSubtotalMinor,
          currency: res.currency,
        });
        if (res.appliedActions.length > 0) {
          setAddedHistory((prev) => [...prev, ...res.appliedActions]);
        }
        if (res.cartChanged) {
          void refreshCart();
        }
        speakText(res.reply);
      } catch (err) {
        setErrorText(errorMessage(err));
      } finally {
        setSending(false);
      }
    },
    [branchId, buildHistory, messages, pendingDrafts, refreshCart, sending, speakText],
  );

  const handleConfirmDrafts = useCallback(async () => {
    if (pendingDrafts.length === 0 || sending) return;
    setSending(true);
    setErrorText(null);
    try {
      const res = await confirmAiWaiterDrafts(
        pendingDrafts.map((d) => ({
          productId: d.productId,
          productVariantId: d.productVariantId,
          quantity: d.quantity,
          modifierIds: d.modifiers.map((m) => m.modifierId),
          removalIngredientIds: d.removals.map((r) => r.ingredientId),
          deliveryNote: d.deliveryNote,
        })),
        branchId ?? undefined,
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          appliedActions: res.appliedActions,
        },
      ]);
      setPendingDrafts([]);
      setShowOrderPanel(false);
      setQuickReplies(res.quickReplies);
      setCartSummary({
        count: res.cartItemCount,
        subtotalMinor: res.cartSubtotalMinor,
        currency: res.currency,
      });
      if (res.appliedActions.length > 0) {
        setAddedHistory((prev) => [...prev, ...res.appliedActions]);
      }
      if (res.cartChanged) {
        void refreshCart();
      }
      speakText(res.reply);
    } catch (err) {
      setErrorText(errorMessage(err));
    } finally {
      setSending(false);
    }
  }, [branchId, pendingDrafts, refreshCart, sending, speakText]);

  const stopRecordingAndSend = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    setRecording(false);
  }, []);

  const toggleVoiceRecording = useCallback(async () => {
    if (sending) return;
    if (recording) {
      stopRecordingAndSend();
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorText('Tarayıcınız ses kaydını desteklemiyor. Yazarak devam edebilirsiniz.');
      return;
    }

    setErrorText(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickSupportedAudioMime();
      const recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        if (blob.size < 256) return;

        setSending(true);
        const placeholderId = `u-voice-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          { id: placeholderId, role: 'user', text: '🎙️ Sesli sipariş gönderiliyor...' },
        ]);

        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await sendAiWaiterChat({
            audioBase64,
            audioMimeType: mimeType,
            branchId: branchId ?? undefined,
            history: buildHistory(messages),
            pendingDrafts,
          });
          setMessages((prev) => [
            ...prev.map((m) =>
              m.id === placeholderId
                ? { ...m, text: res.userTranscript ? `🎙️ ${res.userTranscript}` : '🎙️ Sesli mesaj' }
                : m,
            ),
            {
              id: `a-${Date.now()}`,
              role: 'assistant',
              text: res.reply,
              appliedActions: res.appliedActions,
            },
          ]);
          setQuickReplies(res.quickReplies);
          setPendingDrafts(res.draftItems);
          if (res.cartChanged) {
            void refreshCart();
          }
          speakText(res.reply);
        } catch (err) {
          setMessages((prev) => prev.filter((m) => m.id !== placeholderId));
          setErrorText(errorMessage(err));
        } finally {
          setSending(false);
        }
      };

      recorder.start();
      setRecording(true);
    } catch {
      setErrorText('Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verip tekrar deneyin.');
    }
  }, [
    branchId,
    buildHistory,
    messages,
    pendingDrafts,
    recording,
    refreshCart,
    sending,
    speakText,
    stopRecordingAndSend,
  ]);

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open ? (
        <section
          aria-label="AI Garson Sipariş Asistanı"
          className="flex h-[560px] max-h-[80vh] w-[380px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#FEB300]/30 bg-[#101218] text-[#F3F4F6] shadow-2xl"
        >
          {/* Header */}
          <header className="flex items-center justify-between border-b border-white/10 bg-[#151821] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEB300] text-[#241700]">
                <MaterialIcon name="restaurant_menu" className="text-[20px]" />
              </div>
              <div>
                <h2 className="text-sm font-bold tracking-wide text-white">AI Garson</h2>
                <p className="text-[11px] text-[#9CA3AF]">Sesli & yazılı sipariş asistanı</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowOrderPanel((v) => !v)}
                aria-label="Sipariş detayını göster"
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition ${
                  showOrderPanel || pendingDrafts.length > 0
                    ? 'border-[#FEB300]/60 bg-[#FEB300]/15 text-[#FEB300]'
                    : 'border-white/10 bg-[#1E222E] text-[#E5E7EB] hover:bg-white/10'
                }`}
              >
                <MaterialIcon name="shopping_bag" className="text-[15px]" />
                <span>Sipariş</span>
                {cartSummary.count + pendingDrafts.length > 0 || cartCount > 0 ? (
                  <span className="rounded-full bg-[#FEB300] px-1.5 py-0.2 text-[10px] font-extrabold text-[#241700]">
                    {Math.max(cartSummary.count, cartCount) +
                      pendingDrafts.reduce((acc, d) => acc + d.quantity, 0)}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVoiceReplyEnabled((v) => !v);
                  stopAudioPlayback();
                }}
                title={voiceReplyEnabled ? 'Sesli yanıtı kapat' : 'Sesli yanıtı aç'}
                aria-label={voiceReplyEnabled ? 'Sesli yanıtı kapat' : 'Sesli yanıtı aç'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9CA3AF] transition hover:bg-white/10 hover:text-white"
              >
                <MaterialIcon
                  name={voiceReplyEnabled ? 'volume_up' : 'volume_off'}
                  className="text-[18px]"
                />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Asistanı kapat"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9CA3AF] transition hover:bg-white/10 hover:text-white"
              >
                <MaterialIcon name="close" className="text-[18px]" />
              </button>
            </div>
          </header>

          {/* Collapsible Order Detail Panel (triggered only by the fixed header button) */}
          {showOrderPanel ? (
            <div className="border-b border-[#FEB300]/25 bg-[#151821] px-4 py-3 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-[#FEB300]">
                  Sipariş Detayı
                </span>
                <button
                  type="button"
                  onClick={goToCheckout}
                  className="rounded-md bg-[#FEB300] px-2.5 py-1 font-bold text-[#241700] transition hover:bg-[#FFBA38]"
                >
                  Ödemeye Geç →
                </button>
              </div>
              {pendingDrafts.length > 0 ? (
                <div className="mb-2.5 rounded-lg border border-[#FEB300]/30 bg-[#101218] p-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#FEB300]">
                    <span>Onay Bekleyenler</span>
                    <span>
                      {formatPriceMinor(
                        pendingDrafts
                          .reduce((acc, d) => acc + BigInt(d.lineTotalMinor), 0n)
                          .toString(),
                        pendingDrafts[0]?.currency ?? 'TRY',
                      )}
                    </span>
                  </div>
                  <ul className="space-y-1 text-[#E5E7EB]">
                    {pendingDrafts.map((d) => (
                      <li key={d.draftId} className="flex justify-between gap-2">
                        <span>
                          {d.quantity}x {d.productName}
                          {d.variantName ? ` (${d.variantName})` : ''}
                        </span>
                        <span className="font-semibold text-[#FEB300]">
                          {formatPriceMinor(d.lineTotalMinor, d.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void handleConfirmDrafts()}
                      className="flex-1 rounded-md bg-[#FEB300] px-2.5 py-1.5 text-[11px] font-bold text-[#241700] hover:bg-[#FFBA38] disabled:opacity-50"
                    >
                      Sepete Ekle
                    </button>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => setPendingDrafts([])}
                      className="rounded-md border border-white/15 px-2.5 py-1.5 text-[11px] text-[#9CA3AF] hover:text-white"
                    >
                      Temizle
                    </button>
                  </div>
                </div>
              ) : null}

              {addedHistory.length > 0 ? (
                <ul className="space-y-1 text-[#D1D5DB]">
                  {addedHistory.map((a, i) => (
                    <li key={`hist-${i}`} className="flex items-center justify-between">
                      <span>
                        {a.type === 'REMOVED_CART_LINE'
                          ? `Çıkarıldı: ${a.productName}`
                          : `${a.quantity ?? 1}x ${a.productName}`}
                      </span>
                      {a.lineTotalMinor ? (
                        <span className="text-[#5DDC9A]">
                          {formatPriceMinor(a.lineTotalMinor, cartSummary.currency)}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : pendingDrafts.length === 0 ? (
                <p className="text-[#9CA3AF]">
                  Henüz eklenen ürün yok. Sohbetten siparişinizi oluşturabilirsiniz.
                </p>
              ) : null}

              {cartSummary.count > 0 ? (
                <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 font-semibold text-white">
                  <span>Sepet Toplamı ({cartSummary.count} ürün)</span>
                  <span className="text-[#FEB300]">
                    {formatPriceMinor(cartSummary.subtotalMinor, cartSummary.currency)}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Messages */}
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'rounded-br-sm bg-[#FEB300] font-medium text-[#241700]'
                      : 'rounded-bl-sm border border-white/10 bg-[#1E222E] text-[#F3F4F6]'
                  }`}
                >
                  {m.text}
                </div>
                {m.appliedActions && m.appliedActions.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {m.appliedActions.map((a, idx) => (
                      <span
                        key={`${m.id}-act-${idx}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#5DDC9A]/40 bg-[#5DDC9A]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#5DDC9A]"
                      >
                        <MaterialIcon name="check_circle" className="text-[13px]" />
                        {a.type === 'REMOVED_CART_LINE'
                          ? `${a.productName} çıkarıldı`
                          : `${a.quantity ?? 1}x ${a.productName} sepete eklendi`}
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={goToCheckout}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FEB300] px-3 py-0.5 text-[11px] font-bold text-[#241700] transition hover:bg-[#FFBA38]"
                    >
                      Ödemeye Geç →
                    </button>
                  </div>
                ) : null}
              </div>
            ))}

            {sending ? (
              <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#FEB300]" />
                Garson hazırlıyor...
              </div>
            ) : null}

            {errorText ? (
              <div className="rounded-lg border border-[#FF8F85]/40 bg-[#FF8F85]/10 px-3 py-2 text-xs text-[#FFDAD6]">
                {errorText}
              </div>
            ) : null}
          </div>

          {/* Quick Replies */}
          {!sending &&
          (quickReplies.length > 0 ||
            ((cartSummary.count > 0 || cartCount > 0) &&
              CHECKOUT_PROMPT_RE.test(messages[messages.length - 1]?.text ?? ''))) ? (
            <div className="flex gap-1.5 overflow-x-auto border-t border-white/5 bg-[#12151E] px-3 py-2">
              {(cartSummary.count > 0 || cartCount > 0) &&
              CHECKOUT_PROMPT_RE.test(messages[messages.length - 1]?.text ?? '') ? (
                <button
                  type="button"
                  onClick={goToCheckout}
                  className="shrink-0 rounded-full bg-[#FEB300] px-3.5 py-1 text-xs font-bold text-[#241700] transition hover:bg-[#FFBA38]"
                >
                  Ödemeye Geç →
                </button>
              ) : null}
              {quickReplies
                .filter((qr) => !CHECKOUT_CHIP_RE.test(qr.label.trim()))
                .map((qr, idx) => (
                  <button
                    key={`${qr.label}-${idx}`}
                    type="button"
                    onClick={() => void handleSendText(qr.value)}
                    className="shrink-0 rounded-full border border-[#FEB300]/35 bg-[#FEB300]/10 px-3 py-1 text-xs font-medium text-[#FEB300] transition hover:bg-[#FEB300]/20"
                  >
                    {qr.label}
                  </button>
                ))}
            </div>
          ) : null}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendText(inputText);
            }}
            className="flex items-center gap-2 border-t border-white/10 bg-[#151821] p-3"
          >
            <button
              type="button"
              onClick={() => void toggleVoiceRecording()}
              disabled={sending}
              aria-label={recording ? 'Kaydı durdur ve gönder' : 'Sesli sipariş ver'}
              title={recording ? 'Kaydı durdur ve gönder' : 'Mikrofona basıp konuş'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                recording
                  ? 'animate-pulse bg-[#FF5722] text-white'
                  : 'border border-white/15 bg-[#1E222E] text-[#FEB300] hover:bg-[#282D3C]'
              }`}
            >
              <MaterialIcon name={recording ? 'stop' : 'mic'} className="text-[20px]" />
            </button>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={sending || recording}
              placeholder={recording ? 'Dinleniyor... Durdurmak için bas' : 'Siparişini yaz...'}
              className="h-10 flex-1 rounded-xl border border-white/10 bg-[#090A0D] px-3 text-sm text-white placeholder-[#6B7280] focus:border-[#FEB300] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || recording || inputText.trim().length === 0}
              aria-label="Gönder"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEB300] text-[#241700] transition hover:bg-[#FFBA38] disabled:opacity-40"
            >
              <MaterialIcon name="send" className="text-[18px]" />
            </button>
          </form>
        </section>
      ) : null}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="AI Garson ile sipariş ver"
        className="flex items-center gap-2 rounded-full border border-[#FFBA38]/60 bg-[#FEB300] px-4 py-3 text-sm font-bold text-[#241700] shadow-xl transition hover:scale-[1.02] hover:bg-[#FFBA38] active:scale-[0.98]"
      >
        <MaterialIcon name={open ? 'close' : 'mic'} className="text-[20px]" />
        <span>{open ? 'Kapat' : 'AI Garson'}</span>
      </button>
    </div>
  );
}
