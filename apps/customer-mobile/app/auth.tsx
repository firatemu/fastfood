import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormField } from '../components/form-field';
import { MustardButton } from '../components/ui';
import {
  createCustomerPassword,
  fetchAuthMethods,
  loginWithPassword,
  normalizePhoneInput,
  registerByPhoneAndPassword,
  requestCustomerOtp,
  verifyCustomerOtp,
} from '../lib/auth';
import { authErrorMessage } from '../lib/auth-error';
import { safeReturnDestination } from '../lib/auth-nav';
import { haptic } from '../lib/haptics';
import { otpResendAvailableAt, otpSecondsRemaining } from '../lib/otp-cooldown';
import { trUpper } from '../lib/text';
import { colors, fonts, minTouch, radius, space } from '../theme';

type Tab = 'login' | 'register';
type RegisterStep = 'form' | 'otp';

export default function AuthRoute() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ next?: string }>();
  const next = safeReturnDestination(typeof params.next === 'string' ? params.next : null);

  const [tab, setTab] = useState<Tab>('login');
  const [otpEnabled, setOtpEnabled] = useState(true);
  const [registerStep, setRegisterStep] = useState<RegisterStep>('form');
  const [otpCode, setOtpCode] = useState('');
  const [resendAtMs, setResendAtMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const resendLeft = otpSecondsRemaining(nowMs, resendAtMs);

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [registerPhone, setRegisterPhone] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [kvkk, setKvkk] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchAuthMethods()
      .then((methods) => {
        if (alive) setOtpEnabled(methods.otp);
      })
      .catch(() => {
        // Default to OTP enabled; server remains authoritative.
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (resendAtMs <= 0) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= resendAtMs) {
        clearInterval(id);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [resendAtMs]);

  const finish = useCallback(() => {
    router.replace(next as Href);
  }, [next, router]);

  async function onLogin() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await loginWithPassword(phone.trim(), password);
      finish();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function onRegister() {
    if (busy) return;
    if (!kvkk) {
      setError('Devam etmek için KVKK onayını işaretleyin.');
      return;
    }
    if (!firstName.trim() || !lastName.trim()) {
      setError('Ad ve soyad zorunludur.');
      return;
    }
    if (registerPassword.length < 10) {
      setError('Şifre en az 10 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (otpEnabled) {
        await requestCustomerOtp(registerPhone);
        setOtpCode('');
        setRegisterStep('otp');
        const now = Date.now();
        setNowMs(now);
        setResendAtMs(otpResendAvailableAt(now));
        return;
      }
      const displayName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
      await registerByPhoneAndPassword({
        phoneRaw: registerPhone,
        password: registerPassword,
        displayName: displayName || undefined,
        kvkkAccepted: kvkk,
        newsletterOptIn: newsletter,
      });
      finish();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function onVerifyOtp() {
    if (busy) return;
    const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError('6 haneli SMS doğrulama kodunu girin.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const displayName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
      await verifyCustomerOtp(registerPhone, cleaned, displayName || undefined);
      try {
        await createCustomerPassword(registerPassword);
      } catch {
        // Account may already have a password; session is established.
      }
      finish();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function onResendOtp() {
    if (busy || resendLeft > 0) return;
    setBusy(true);
    setError(null);
    try {
      await requestCustomerOtp(registerPhone);
      const now = Date.now();
      setNowMs(now);
      setResendAtMs(otpResendAvailableAt(now));
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const ctaLabel =
    tab === 'login'
      ? 'Giriş yap'
      : registerStep === 'otp'
        ? 'Doğrula ve Üye Ol'
        : otpEnabled
          ? 'Doğrulama Kodu Gönder'
          : 'Üye ol';

  const onCtaPress = () => {
    if (tab === 'login') {
      void onLogin();
    } else if (registerStep === 'otp') {
      void onVerifyOtp();
    } else {
      void onRegister();
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kapat"
          onPress={() => router.back()}
          style={styles.close}
        >
          <MaterialCommunityIcons name="close" size={22} color={colors.onSurface} />
        </Pressable>

        <View style={styles.hero}>
          <View style={styles.glow} />
          <Text style={styles.brand}>BURGER HOME</Text>
          <Text style={styles.kicker}>Hesabına gir, siparişine devam et</Text>
        </View>

        <View style={styles.tabs}>
          <Pressable
            onPress={() => {
              haptic.light();
              setError(null);
              setTab('login');
            }}
            style={[styles.tab, tab === 'login' && styles.tabOn]}
          >
            <Text style={[styles.tabLabel, tab === 'login' && styles.tabLabelOn]}>
              {trUpper('Giriş')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              haptic.light();
              setError(null);
              setTab('register');
            }}
            style={[styles.tab, tab === 'register' && styles.tabOn]}
          >
            <Text style={[styles.tabLabel, tab === 'register' && styles.tabLabelOn]}>
              {trUpper('Kayıt')}
            </Text>
          </Pressable>
        </View>

        {tab === 'login' ? (
          <>
            <FormField
              label="Telefon"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              maxLength={20}
            />
            <FormField
              label="Şifre"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              textContentType="password"
              autoComplete="password"
            />
          </>
        ) : registerStep === 'otp' ? (
          <>
            <Text style={styles.hint}>
              {normalizePhoneInput(registerPhone)} numarasına gönderilen 6 haneli SMS doğrulama
              kodunu girin.
            </Text>
            <FormField
              label="Doğrulama Kodu"
              value={otpCode}
              onChangeText={(v) => setOtpCode(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              maxLength={6}
            />
            <View style={styles.otpActions}>
              <Pressable
                accessibilityRole="button"
                disabled={resendLeft > 0 || busy}
                onPress={() => void onResendOtp()}
                style={styles.legalLink}
              >
                <Text style={[styles.forgot, resendLeft > 0 && styles.disabledText]}>
                  {resendLeft > 0 ? `Tekrar Gönder (${resendLeft} sn)` : 'Tekrar Kod Gönder'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setError(null);
                  setRegisterStep('form');
                }}
                style={styles.legalLink}
              >
                <Text style={styles.hint}>Numarayı Değiştir</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.hint}>
              {otpEnabled
                ? 'Bilgilerini gir, telefonuna gönderilecek SMS doğrulama koduyla üyeliğini tamamla.'
                : 'Telefon + şifre ile hemen üye ol.'}
            </Text>
            <FormField
              label="Ad"
              value={firstName}
              onChangeText={setFirstName}
              autoComplete="given-name"
            />
            <FormField
              label="Soyad"
              value={lastName}
              onChangeText={setLastName}
              autoComplete="family-name"
            />
            <FormField
              label="Telefon"
              value={registerPhone}
              onChangeText={setRegisterPhone}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              maxLength={20}
            />
            <FormField
              label="Şifre"
              value={registerPassword}
              onChangeText={setRegisterPassword}
              secureTextEntry
              textContentType="newPassword"
              autoComplete="password-new"
            />
            <View style={styles.switches}>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>
                  KVKK aydınlatma metnini okudum ve kabul ediyorum.
                </Text>
                <Switch
                  value={kvkk}
                  onValueChange={setKvkk}
                  trackColor={{ false: colors.surfaceHighest, true: colors.mustardPressed }}
                  thumbColor={kvkk ? colors.mustard : colors.ash}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/legal')}
                style={styles.legalLink}
              >
                <Text style={styles.forgot}>{trUpper('KVKK ve yasal metinleri incele')}</Text>
              </Pressable>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Kampanya e-postası / bülten (isteğe bağlı)</Text>
                <Switch
                  value={newsletter}
                  onValueChange={setNewsletter}
                  trackColor={{ false: colors.surfaceHighest, true: colors.mustardPressed }}
                  thumbColor={newsletter ? colors.mustard : colors.ash}
                />
              </View>
            </View>
          </>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <LinearGradient
          colors={[colors.mustard, colors.mustardPressed]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.ctaWrap}
        >
          <MustardButton label={ctaLabel} loading={busy} onPress={onCtaPress} />
        </LinearGradient>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  scroll: { paddingHorizontal: space.margin, gap: 12 },
  close: {
    width: minTouch,
    height: minTouch,
    borderRadius: minTouch / 2,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-end',
  },
  hero: { alignItems: 'center', paddingVertical: space.lg },
  glow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: colors.mustardBloom,
    top: -20,
  },
  brand: { fontFamily: fonts.anton, fontSize: 36, color: colors.mustard, letterSpacing: 1 },
  kicker: { fontFamily: fonts.jakarta, fontSize: 14, color: colors.ash, marginTop: 6 },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 4,
  },
  tab: {
    flex: 1,
    minHeight: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  tabOn: { backgroundColor: colors.surfaceHigh },
  tabLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.ash,
  },
  tabLabelOn: { color: colors.mustard },
  hint: { fontFamily: fonts.jakarta, fontSize: 13, color: colors.ash },
  otpActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  disabledText: { opacity: 0.45 },
  switches: { gap: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchLabel: {
    flex: 1,
    fontFamily: fonts.jakarta,
    fontSize: 13,
    color: colors.onSurface,
    lineHeight: 18,
  },
  forgot: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.mustard,
  },
  legalLink: {
    minHeight: minTouch,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  error: { fontFamily: fonts.jakarta, fontSize: 13, color: colors.error },
  ctaWrap: { borderRadius: radius.md, overflow: 'hidden' },
});
