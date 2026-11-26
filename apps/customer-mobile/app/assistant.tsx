import { MaterialCommunityIcons } from '@expo/vector-icons';
import type {
  AiWaiterAppliedAction,
  AiWaiterDraftItem,
  AiWaiterMessage,
  AiWaiterQuickReply,
} from '@fastfood/contracts';
import {
  AudioModule,
  createAudioPlayer,
  RecordingPresets,
  useAudioRecorder,
  type AudioPlayer,
} from 'expo-audio';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { confirmAiWaiterDrafts, sendAiWaiterChat, speakAiWaiterText } from '../lib/ai-waiter';
import { formatApiError } from '../lib/api';
import { authRouteParams } from '../lib/auth-nav';
import { usePreferredBranchId } from '../lib/branch-preference';
import { haptic } from '../lib/haptics';
import { formatTryMinor } from '../lib/money';
import { useCustomerSession } from '../lib/use-session';
import { colors, fonts, radius, space } from '../theme';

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

async function uriToBase64(uri: string): Promise<string> {
  const response = await fetch(uri);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Ses kaydı okunamadı.'));
    reader.readAsDataURL(blob);
  });
}

export default function AssistantScreen() {
  const router = useRouter();
  const session = useCustomerSession();
  const branchId = usePreferredBranchId();
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [messages, setMessages] = useState<UiMessage[]>([WELCOME_MESSAGE]);
  const [quickReplies, setQuickReplies] = useState<AiWaiterQuickReply[]>(INITIAL_QUICK_REPLIES);
  const [pendingDrafts, setPendingDrafts] = useState<AiWaiterDraftItem[]>([]);
  const [addedHistory, setAddedHistory] = useState<AiWaiterAppliedAction[]>([]);
  const [showOrderPanel, setShowOrderPanel] = useState(false);
  const [cartSummary, setCartSummary] = useState<{
    count: number;
    subtotalMinor: string;
    currency: string;
  }>({ count: 0, subtotalMinor: '0', currency: 'TRY' });
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);

  const scrollRef = useRef<ScrollView | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const speakSeqRef = useRef(0);

  const stopAudioPlayback = useCallback(() => {
    speakSeqRef.current += 1;
    if (playerRef.current) {
      try {
        playerRef.current.pause();
        playerRef.current.remove();
      } catch {
        // Ignore already released player.
      }
      playerRef.current = null;
    }
    void Speech.stop();
  }, []);

  useEffect(() => {
    return () => {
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
            const player = createAudioPlayer({
              uri: `data:${speech.mimeType};base64,${speech.audioBase64}`,
            });
            playerRef.current = player;
            player.play();
            return;
          } catch {
            // Fall back to device Turkish TTS.
          }
        }
        Speech.speak(text, { language: 'tr-TR', rate: 1.0 });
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

      haptic.light();
      const userMsg: UiMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
      setMessages((prev) => [...prev, userMsg]);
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
        speakText(res.reply);
      } catch (err) {
        setErrorText(formatApiError(err));
      } finally {
        setSending(false);
      }
    },
    [branchId, buildHistory, messages, pendingDrafts, sending, speakText],
  );

  const handleConfirmDrafts = useCallback(async () => {
    if (pendingDrafts.length === 0 || sending) return;
    haptic.medium();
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
      speakText(res.reply);
    } catch (err) {
      setErrorText(formatApiError(err));
    } finally {
      setSending(false);
    }
  }, [branchId, pendingDrafts, sending, speakText]);

  const toggleVoiceRecording = useCallback(async () => {
    if (sending) return;
    setErrorText(null);

    if (recording) {
      haptic.light();
      setRecording(false);
      try {
        await audioRecorder.stop();
        const uri = audioRecorder.uri;
        if (!uri) return;

        setSending(true);
        const placeholderId = `u-voice-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          { id: placeholderId, role: 'user', text: '🎙️ Sesli sipariş gönderiliyor...' },
        ]);

        const audioBase64 = await uriToBase64(uri);
        const res = await sendAiWaiterChat({
          audioBase64,
          audioMimeType: 'audio/m4a',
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
        setCartSummary({
          count: res.cartItemCount,
          subtotalMinor: res.cartSubtotalMinor,
          currency: res.currency,
        });
        if (res.appliedActions.length > 0) {
          setAddedHistory((prev) => [...prev, ...res.appliedActions]);
        }
        speakText(res.reply);
      } catch (err) {
        setErrorText(formatApiError(err));
      } finally {
        setSending(false);
      }
      return;
    }

    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setErrorText('Sesli sipariş için mikrofon izni gerekli.');
        return;
      }
      haptic.medium();
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setRecording(true);
    } catch {
      setErrorText('Ses kaydı başlatılamadı. Yazarak devam edebilirsiniz.');
    }
  }, [audioRecorder, branchId, buildHistory, messages, pendingDrafts, recording, sending, speakText]);

  const openCheckout = useCallback(() => {
    stopAudioPlayback();
    if (session) {
      router.push('/checkout');
    } else {
      router.push({ pathname: '/auth', params: authRouteParams('/checkout') });
    }
  }, [router, session, stopAudioPlayback]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Geri dön"
            style={styles.iconBtn}
          >
            <MaterialCommunityIcons name="arrow-left" size={22} color={colors.onSurface} />
          </Pressable>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle}>AI Garson</Text>
            <Text style={styles.headerSub}>Sesli & yazılı sipariş asistanı</Text>
          </View>
          <Pressable
            onPress={() => setShowOrderPanel((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel="Sipariş detayını göster"
            style={[
              styles.orderBtn,
              (showOrderPanel || pendingDrafts.length > 0) && styles.orderBtnActive,
            ]}
          >
            <MaterialCommunityIcons
              name="shopping-outline"
              size={16}
              color={showOrderPanel || pendingDrafts.length > 0 ? colors.mustard : colors.onSurface}
            />
            <Text
              style={[
                styles.orderBtnText,
                (showOrderPanel || pendingDrafts.length > 0) && styles.orderBtnTextActive,
              ]}
            >
              Sipariş
              {cartSummary.count + pendingDrafts.length > 0
                ? ` (${cartSummary.count + pendingDrafts.reduce((acc, d) => acc + d.quantity, 0)})`
                : ''}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setVoiceReplyEnabled((v) => !v);
              stopAudioPlayback();
            }}
            accessibilityRole="button"
            accessibilityLabel={voiceReplyEnabled ? 'Sesli yanıtı kapat' : 'Sesli yanıtı aç'}
            style={styles.iconBtn}
          >
            <MaterialCommunityIcons
              name={voiceReplyEnabled ? 'volume-high' : 'volume-off'}
              size={22}
              color={voiceReplyEnabled ? colors.mustard : colors.onSurfaceVariant}
            />
          </Pressable>
        </View>

        {/* Collapsible Order Detail Panel (fixed under header, never pushes chat questions away) */}
        {showOrderPanel ? (
          <View style={styles.orderPanel}>
            <View style={styles.draftHeader}>
              <Text style={styles.draftTitle}>SİPARİŞ DETAYI</Text>
              <Pressable onPress={openCheckout} style={styles.goCartBtn}>
                <Text style={styles.goCartText}>Ödemeye Geç →</Text>
              </Pressable>
            </View>
            {pendingDrafts.length > 0 ? (
              <View style={styles.draftCard}>
                <View style={styles.draftHeader}>
                  <Text style={styles.draftTitle}>ONAY BEKLEYENLER</Text>
                  <Text style={styles.draftTotal}>
                    {formatTryMinor(
                      pendingDrafts
                        .reduce((acc, d) => acc + BigInt(d.lineTotalMinor), 0n)
                        .toString(),
                      pendingDrafts[0]?.currency ?? 'TRY',
                    )}
                  </Text>
                </View>
                {pendingDrafts.map((d) => (
                  <View key={d.draftId} style={styles.draftRow}>
                    <Text style={styles.draftItemName}>
                      {d.quantity}x {d.productName}
                      {d.variantName ? ` (${d.variantName})` : ''}
                    </Text>
                    <Text style={styles.draftItemPrice}>
                      {formatTryMinor(d.lineTotalMinor, d.currency)}
                    </Text>
                  </View>
                ))}
                <View style={styles.draftButtons}>
                  <Pressable
                    disabled={sending}
                    onPress={() => void handleConfirmDrafts()}
                    style={styles.confirmBtn}
                  >
                    <Text style={styles.confirmBtnText}>Sepete Ekle</Text>
                  </Pressable>
                  <Pressable
                    disabled={sending}
                    onPress={() => setPendingDrafts([])}
                    style={styles.cancelBtn}
                  >
                    <Text style={styles.cancelBtnText}>Temizle</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
            {addedHistory.length > 0 ? (
              addedHistory.map((a, idx) => (
                <View key={`hist-${idx}`} style={styles.draftRow}>
                  <Text style={styles.draftItemName}>
                    {a.type === 'REMOVED_CART_LINE'
                      ? `Çıkarıldı: ${a.productName}`
                      : `${a.quantity ?? 1}x ${a.productName}`}
                  </Text>
                  {a.lineTotalMinor ? (
                    <Text style={styles.draftMod}>
                      {formatTryMinor(a.lineTotalMinor, cartSummary.currency)}
                    </Text>
                  ) : null}
                </View>
              ))
            ) : pendingDrafts.length === 0 ? (
              <Text style={styles.headerSub}>
                Henüz eklenen ürün yok. Sohbetten siparişinizi oluşturabilirsiniz.
              </Text>
            ) : null}
            {cartSummary.count > 0 ? (
              <View style={styles.orderTotalRow}>
                <Text style={styles.draftItemName}>Sepet Toplamı ({cartSummary.count} ürün)</Text>
                <Text style={styles.draftItemPrice}>
                  {formatTryMinor(cartSummary.subtotalMinor, cartSummary.currency)}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Messages */}
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.messageList}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {messages.map((m) => (
            <View
              key={m.id}
              style={[
                styles.msgWrap,
                m.role === 'user' ? styles.msgWrapUser : styles.msgWrapAssistant,
              ]}
            >
              <View
                style={[
                  styles.bubble,
                  m.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant,
                ]}
              >
                <Text
                  style={[
                    styles.bubbleText,
                    m.role === 'user' ? styles.bubbleTextUser : styles.bubbleTextAssistant,
                  ]}
                >
                  {m.text}
                </Text>
              </View>
              {m.appliedActions && m.appliedActions.length > 0 ? (
                <View style={styles.actionsRow}>
                  {m.appliedActions.map((a, idx) => (
                    <View key={`${m.id}-act-${idx}`} style={styles.actionBadge}>
                      <MaterialCommunityIcons name="check-circle" size={14} color={colors.ok} />
                      <Text style={styles.actionBadgeText}>
                        {a.type === 'REMOVED_CART_LINE'
                          ? `${a.productName} çıkarıldı`
                          : `${a.quantity ?? 1}x ${a.productName} eklendi`}
                      </Text>
                    </View>
                  ))}
                  <Pressable onPress={openCheckout} style={styles.goCartBtn}>
                    <Text style={styles.goCartText}>Ödemeye Geç →</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))}

          {sending ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={colors.mustard} />
              <Text style={styles.loadingText}>Garson hazırlıyor...</Text>
            </View>
          ) : null}

          {errorText ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorText}</Text>
            </View>
          ) : null}
        </ScrollView>

        {/* Quick Replies */}
        {!sending &&
        (quickReplies.length > 0 ||
          (cartSummary.count > 0 &&
            CHECKOUT_PROMPT_RE.test(messages[messages.length - 1]?.text ?? ''))) ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickRow}
            style={styles.quickWrap}
          >
            {cartSummary.count > 0 &&
            CHECKOUT_PROMPT_RE.test(messages[messages.length - 1]?.text ?? '') ? (
              <Pressable onPress={openCheckout} style={styles.checkoutChip}>
                <Text style={styles.checkoutChipText}>Ödemeye Geç →</Text>
              </Pressable>
            ) : null}
            {quickReplies
              .filter((qr) => !CHECKOUT_CHIP_RE.test(qr.label.trim()))
              .map((qr, idx) => (
                <Pressable
                  key={`${qr.label}-${idx}`}
                  onPress={() => void handleSendText(qr.value)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>{qr.label}</Text>
                </Pressable>
              ))}
          </ScrollView>
        ) : null}

        {/* Input Bar */}
        <View style={styles.inputBar}>
          <Pressable
            onPress={() => void toggleVoiceRecording()}
            disabled={sending}
            accessibilityRole="button"
            accessibilityLabel={recording ? 'Kaydı durdur ve gönder' : 'Sesli sipariş ver'}
            style={[styles.micBtn, recording && styles.micBtnActive]}
          >
            <MaterialCommunityIcons
              name={recording ? 'stop' : 'microphone'}
              size={22}
              color={recording ? colors.white : colors.mustard}
            />
          </Pressable>
          <TextInput
            value={inputText}
            onChangeText={setInputText}
            editable={!sending && !recording}
            placeholder={recording ? 'Dinleniyor... Durdurmak için bas' : 'Siparişini yaz...'}
            placeholderTextColor={colors.onSurfaceVariant}
            returnKeyType="send"
            onSubmitEditing={() => void handleSendText(inputText)}
            style={styles.input}
          />
          <Pressable
            onPress={() => void handleSendText(inputText)}
            disabled={sending || recording || inputText.trim().length === 0}
            accessibilityRole="button"
            accessibilityLabel="Gönder"
            style={[
              styles.sendBtn,
              (sending || recording || inputText.trim().length === 0) && styles.sendBtnDisabled,
            ]}
          >
            <MaterialCommunityIcons name="send" size={20} color={colors.onMustard} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: space.gutter,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  orderBtnActive: {
    backgroundColor: colors.goldSoft,
    borderColor: colors.goldBorder,
  },
  orderBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.onSurface,
  },
  orderBtnTextActive: {
    color: colors.mustard,
  },
  orderPanel: {
    backgroundColor: colors.surfaceLow,
    borderBottomWidth: 1,
    borderBottomColor: colors.goldBorder,
    paddingHorizontal: space.gutter,
    paddingVertical: 12,
    gap: 8,
  },
  orderTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingTop: 8,
  },
  headerTitleWrap: { flex: 1 },
  headerTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 16,
    color: colors.onSurface,
  },
  headerSub: {
    fontFamily: fonts.jakarta,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  messageList: {
    padding: space.gutter,
    gap: 12,
    paddingBottom: 24,
  },
  msgWrap: { maxWidth: '88%' },
  msgWrapUser: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  msgWrapAssistant: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: {
    borderRadius: radius.xl,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleUser: {
    backgroundColor: colors.mustard,
    borderBottomRightRadius: 4,
  },
  bubbleAssistant: {
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontFamily: fonts.jakarta,
    fontSize: 14,
    lineHeight: 20,
  },
  bubbleTextUser: { color: colors.onMustard, fontFamily: fonts.jakartaMedium },
  bubbleTextAssistant: { color: colors.onSurface },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  actionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.okContainer,
    borderColor: colors.okBorder,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  actionBadgeText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.ok,
  },
  goCartBtn: {
    backgroundColor: colors.goldSoft,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  goCartText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
  },
  draftCard: {
    backgroundColor: colors.surface,
    borderColor: colors.goldBorder,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    gap: 8,
  },
  draftHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  draftTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: colors.mustard,
  },
  draftTotal: {
    fontFamily: fonts.jakartaBold,
    fontSize: 14,
    color: colors.onSurface,
  },
  draftRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  draftItemName: {
    fontFamily: fonts.jakartaMedium,
    fontSize: 13,
    color: colors.onSurface,
  },
  draftMod: {
    fontFamily: fonts.jakarta,
    fontSize: 11,
    color: colors.ok,
  },
  draftRem: {
    fontFamily: fonts.jakarta,
    fontSize: 11,
    color: colors.danger,
  },
  draftItemPrice: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.mustard,
  },
  draftButtons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  confirmBtn: {
    flex: 1,
    backgroundColor: colors.mustard,
    borderRadius: radius.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  confirmBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.onMustard,
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontFamily: fonts.jakartaMedium,
    fontSize: 13,
    color: colors.onSurfaceVariant,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontFamily: fonts.jakarta,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  errorBox: {
    backgroundColor: colors.dangerContainer,
    borderColor: colors.dangerBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
  },
  errorText: {
    fontFamily: fonts.jakarta,
    fontSize: 12,
    color: colors.onDangerContainer,
  },
  quickWrap: {
    maxHeight: 48,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.surfaceLow,
  },
  quickRow: {
    paddingHorizontal: space.gutter,
    paddingVertical: 8,
    gap: 8,
    alignItems: 'center',
  },
  quickChip: {
    backgroundColor: colors.goldSoft,
    borderColor: colors.goldBorder,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickChipText: {
    fontFamily: fonts.jakartaMedium,
    fontSize: 12,
    color: colors.mustard,
  },
  checkoutChip: {
    backgroundColor: colors.mustard,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  checkoutChipText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.onMustard,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: space.gutter,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  micBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBtnActive: {
    backgroundColor: colors.flame,
    borderColor: colors.flameDeep,
  },
  input: {
    flex: 1,
    height: 42,
    borderRadius: radius.lg,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    paddingHorizontal: 12,
    fontFamily: fonts.jakarta,
    fontSize: 14,
    color: colors.onSurface,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.lg,
    backgroundColor: colors.mustard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.4 },
});
