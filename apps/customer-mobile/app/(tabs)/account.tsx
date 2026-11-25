import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiError } from '@fastfood/api-client';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState, type ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FloatingMiniCart } from '../../components/floating-mini-cart';
import { FormField } from '../../components/form-field';
import { ScrollToTopFab, useScrollToTop } from '../../components/scroll-to-top';
import { ErrorBlock, LoadingBlock, MustardButton, SecondaryButton } from '../../components/ui';
import { useCartCount } from '../../components/use-cart-count';
import { fetchCustomerProfile, fetchLoyaltyPoints, patchCustomerProfile } from '../../lib/account';
import { formatApiError } from '../../lib/api';
import { logoutCustomer } from '../../lib/auth';
import { authErrorMessage } from '../../lib/auth-error';
import { haptic } from '../../lib/haptics';
import { formatTryMinor } from '../../lib/money';
import { fetchMyOrders } from '../../lib/orders';
import { profileFormToPatch, profileToForm, type ProfileForm } from '../../lib/profile-map';
import type { CustomerOrder, CustomerProfile } from '../../lib/schemas';
import { restoreSession } from '../../lib/session';
import { trUpper } from '../../lib/text';
import { useAuthBootstrap, useCustomerSession } from '../../lib/use-session';
import { colors, fonts, minTouch, radius, space } from '../../theme';

type AccountIcon = ComponentProps<typeof MaterialCommunityIcons>['name'];

export default function AccountRoute() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const top = useScrollToTop();
  const router = useRouter();
  const session = useCustomerSession();
  const bootstrap = useAuthBootstrap();
  const cartCount = useCartCount();

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [points, setPoints] = useState<string | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>({ displayName: '', email: '', locale: 'tr-TR' });
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const load = useCallback(() => {
    if (!session) {
      setProfile(null);
      setPoints(null);
      setOrders([]);
      return;
    }
    setStatus('loading');
    void (async () => {
      try {
        const next = await fetchCustomerProfile();
        setProfile(next);
        setForm(profileToForm(next));
        setStatus('ready');
        setError(null);
        try {
          setPoints(await fetchLoyaltyPoints());
        } catch {
          setPoints(null);
        }
        try {
          const rows = await fetchMyOrders();
          setOrders(rows.slice(0, 3));
        } catch {
          setOrders([]);
        }
      } catch (err) {
        if (
          err instanceof ApiError &&
          (err.status === 401 || err.envelope?.error?.code === 'AUTH_UNAUTHENTICATED')
        ) {
          void logoutCustomer();
          setProfile(null);
          setStatus('idle');
          return;
        }
        setError(formatApiError(err));
        setStatus('error');
      }
    })();
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function onSaveProfile() {
    if (!profile || saving) return;
    const mapped = profileFormToPatch(form, profile);
    if (!mapped.ok) {
      setError(mapped.message);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const next = await patchCustomerProfile(mapped.patch);
      setProfile(next);
      setForm(profileToForm(next));
      setEditing(false);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function onLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logoutCustomer();
      setProfile(null);
      setPoints(null);
      setEditing(false);
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace('/(tabs)/account');
    } finally {
      setLoggingOut(false);
    }
  }

  if (bootstrap === 'pending') {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <LoadingBlock label="Oturum kontrol ediliyor…" />
      </View>
    );
  }

  if (bootstrap === 'offline' && !session) {
    return (
      <View style={[styles.root, { paddingTop: insets.top, padding: space.margin }]}>
        <ErrorBlock
          title="Oturum doğrulanamadı"
          message="Ağ yokken hesap bilgisi gösterilmez."
          onRetry={() => void restoreSession()}
        />
      </View>
    );
  }

  if (!session) {
    return (
      <View style={styles.screenRoot}>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: insets.top + 18, paddingBottom: cartCount > 0 ? 104 : 32 },
          ]}
        >
          <View style={styles.pageHeading}>
            <Text style={styles.eyebrow}>{trUpper('BURGER HOME')}</Text>
            <Text style={styles.headline}>{trUpper('Hesabın Burada')}</Text>
            <Text style={styles.body}>
              Giriş yap; adreslerini, tercihlerini, Ateş Çarkı ödüllerini ve siparişlerini tek
              yerden yönet.
            </Text>
          </View>
          <View style={styles.guestPanel}>
            <View style={styles.guestMark}>
              <MaterialCommunityIcons name="account-outline" size={28} color={colors.onMustard} />
            </View>
            <View style={styles.guestCopy}>
              <Text style={styles.guestTitle}>Üyeliğine devam et</Text>
              <Text style={styles.body}>Sipariş geçmişin ve avantajların seni bekliyor.</Text>
            </View>
            <MustardButton
              label="Giriş yap / kayıt ol"
              onPress={() => router.push({ pathname: '/auth', params: { next: '/(tabs)/account' } })}
            />
          </View>
          <View style={styles.menuGroup}>
            <Text style={styles.section}>{trUpper('Misafir olarak keşfet')}</Text>
            <View style={styles.destinationList}>
              <AccountDestination
                icon="shopping-outline"
                title="Siparişler"
                subtitle="Geçmiş ve takip"
                onPress={() => router.push('/(tabs)/orders')}
              />
              <AccountDestination
                icon="storefront-outline"
                title="Şubeler & hikâye"
                subtitle="Şube bulucu, saatler ve yol tarifi"
                onPress={() => router.push('/branches')}
              />
              <AccountDestination
                icon="tag-outline"
                title="Fırsatlar"
                onPress={() => router.push('/(tabs)/deals')}
              />
              <AccountDestination
                icon="qrcode"
                title="Masa kodu"
                subtitle="Giriş yapmadan kullan"
                onPress={() => router.push('/table')}
              />
              <AccountDestination
                icon="file-document-outline"
                title="Yasal bilgiler"
                onPress={() => router.push('/legal')}
              />
              <AccountDestination
                icon="information-outline"
                title="Alerjen rehberi"
                onPress={() => router.push('/legal/allergens')}
              />
            </View>
          </View>
        </ScrollView>
        <FloatingMiniCart bottom={12} />
      </View>
    );
  }

  if (status === 'loading' || status === 'idle') {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <LoadingBlock label="Profil yükleniyor…" />
      </View>
    );
  }

  if (status === 'error' || !profile) {
    return (
      <View style={[styles.root, { paddingTop: insets.top, padding: space.margin }]}>
        <ErrorBlock title="Profil yüklenemedi" message={error ?? 'Tekrar dene.'} onRetry={load} />
      </View>
    );
  }

  const name = profile.displayName?.trim() || 'BURGER HOME üyesi';
  const phoneVerified = profile.phoneVerified === true;
  const recent = orders.slice(0, 3);

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        ref={scrollRef}
        onScroll={top.onScroll}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 14, paddingBottom: cartCount > 0 ? 104 : 36 },
        ]}
      >
        <View style={styles.pageHeading}>
          <Text style={styles.eyebrow}>{trUpper('BURGER HOME')}</Text>
          <Text style={styles.headline}>{trUpper('Hesabım')}</Text>
        </View>

        {editing ? (
          <View style={styles.profilePanel}>
            <Text style={styles.section}>{trUpper('Kişisel bilgiler')}</Text>
            <FormField
              label="Görünen ad"
              value={form.displayName}
              onChangeText={(displayName) => setForm((current) => ({ ...current, displayName }))}
            />
            <FormField
              label="E-posta"
              value={form.email}
              autoCapitalize="none"
              keyboardType="email-address"
              onChangeText={(email) => setForm((current) => ({ ...current, email }))}
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <MustardButton
              label="Değişiklikleri kaydet"
              loading={saving}
              onPress={() => void onSaveProfile()}
            />
            <SecondaryButton label="Vazgeç" onPress={() => setEditing(false)} />
          </View>
        ) : (
          <View style={styles.vipCard}>
            <View style={styles.identityRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarInitial}>
                  {name.charAt(0).toLocaleUpperCase('tr-TR')}
                </Text>
              </View>
              <View style={styles.memberCopy}>
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {profile.email ?? profile.phone ?? 'İletişim bilgisi ekle'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bilgileri düzenle"
                onPress={() => {
                  haptic.light();
                  setEditing(true);
                }}
                style={styles.editBadge}
              >
                <MaterialCommunityIcons name="pencil-outline" size={16} color={colors.mustard} />
              </Pressable>
            </View>

            <View style={styles.vipStatsRow}>
              <View style={styles.readOnlyBox}>
                <Text style={styles.meta}>Telefon</Text>
                <Text style={styles.phoneValue} numberOfLines={1}>
                  {profile.phone ?? 'Eklenmemiş'}
                </Text>
                <View style={styles.dotRow}>
                  <View style={[styles.dot, phoneVerified ? styles.dotOn : styles.dotOff]} />
                  <Text style={phoneVerified ? styles.metaOn : styles.metaWarn}>
                    {profile.phone ? (phoneVerified ? 'Doğrulandı' : 'Doğrulanmadı') : 'Eklenmedi'}
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  haptic.light();
                  router.push('/account/club');
                }}
                style={styles.clubPointsBox}
              >
                <Text style={styles.clubLabel}>{trUpper('Club Puanı')}</Text>
                <Text style={styles.clubPointsValue}>{points ?? '0'}</Text>
                <Text style={styles.clubLink}>Ayrıcalıklar →</Text>
              </Pressable>
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        )}

        <View style={styles.quickGrid}>
          <QuickTile
            icon="map-marker-outline"
            title="Adreslerim"
            onPress={() => router.push('/account/addresses')}
          />
          <QuickTile
            icon="heart-outline"
            title="Favoriler"
            onPress={() => router.push('/account/favorites')}
          />
          <QuickTile
            icon="creation"
            title="Ateş Çarkı"
            onPress={() => router.push('/account/spin')}
          />
          <QuickTile icon="qrcode" title="Masa QR" onPress={() => router.push('/table')} />
        </View>

        <View style={styles.ordersPanel}>
          <View style={styles.panelHead}>
            <Text style={styles.section}>{trUpper('Son siparişler')}</Text>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => router.push('/(tabs)/orders')}
            >
              <Text style={styles.link}>Tümünü gör</Text>
            </Pressable>
          </View>
          {recent.length === 0 ? (
            <View style={styles.emptyOrders}>
              <MaterialCommunityIcons
                name="receipt-text-outline"
                size={22}
                color={colors.mustard}
              />
              <Text style={styles.body}>Henüz sipariş yok.</Text>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => router.push('/(tabs)')}
              >
                <Text style={styles.link}>Menüye git</Text>
              </Pressable>
            </View>
          ) : (
            recent.map((order) => (
              <Pressable
                key={order.id}
                accessibilityRole="button"
                style={styles.orderRow}
                onPress={() => router.push(`/orders/${order.id}`)}
              >
                <View style={styles.copy}>
                  <Text style={styles.label} numberOfLines={1}>
                    #{order.displayNumber ?? order.id.slice(0, 8)}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {order.statusLabel ?? order.status}
                  </Text>
                </View>
                <Text style={styles.amount}>
                  {order.finalPayableMinor
                    ? formatTryMinor(order.finalPayableMinor, order.currency ?? 'TRY')
                    : '—'}
                </Text>
              </Pressable>
            ))
          )}
        </View>

        <View style={styles.menuGroup}>
          <View style={styles.panelHead}>
            <Text style={styles.section}>{trUpper('Hesap ve Tercihler')}</Text>
          </View>
          <View style={styles.destinationList}>
            <AccountDestination
              icon="account-cog-outline"
              title="Kişisel bilgiler"
              subtitle={[profile.phone, profile.email].filter(Boolean).join(' · ') || 'Eksik bilgi'}
              onPress={() => setEditing(true)}
            />
            <AccountDestination
              icon="cog-outline"
              title="Bildirim ve iletişim tercihleri"
              onPress={() => router.push('/account/settings')}
            />
            <AccountDestination
              icon="shield-lock-outline"
              title="Güvenlik ve şifre"
              onPress={() => router.push('/account/security')}
            />
            <AccountDestination
              icon="bell-outline"
              title="Bildirim kutusu"
              onPress={() => router.push('/account/notifications')}
            />
          </View>
        </View>

        <View style={styles.menuGroup}>
          <View style={styles.panelHead}>
            <Text style={styles.section}>{trUpper('Keşif, Destek ve Yasal')}</Text>
          </View>
          <View style={styles.destinationList}>
            <AccountDestination
              icon="storefront-outline"
              title="Şubeler & hikâye"
              subtitle="Şube bulucu, saatler ve yol tarifi"
              onPress={() => router.push('/branches')}
            />
            <AccountDestination
              icon="tag-outline"
              title="Fırsatlar & kampanyalar"
              onPress={() => router.push('/(tabs)/deals')}
            />
            <AccountDestination
              icon="lifebuoy"
              title="Destek"
              onPress={() => router.push('/account/support')}
            />
            <AccountDestination
              icon="information-outline"
              title="Alerjen rehberi"
              onPress={() => router.push('/legal/allergens')}
            />
            <AccountDestination
              icon="file-document-outline"
              title="Yasal bilgiler"
              onPress={() => router.push('/legal')}
            />
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={loggingOut}
          onPress={() => void onLogout()}
          style={styles.logout}
        >
          <MaterialCommunityIcons name="logout-variant" size={19} color={colors.error} />
          <Text style={styles.logoutLabel}>{loggingOut ? 'Çıkış yapılıyor…' : 'Çıkış yap'}</Text>
        </Pressable>
      </ScrollView>

      <FloatingMiniCart bottom={12} />
      <ScrollToTopFab visible={top.visible} scrollRef={scrollRef} bottom={cartCount > 0 ? 78 : 16} />
    </View>
  );
}

function QuickTile(props: { icon: AccountIcon; title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptic.light();
        props.onPress();
      }}
      style={({ pressed }) => [styles.quickTile, pressed && styles.destinationPressed]}
    >
      <View style={styles.quickIcon}>
        <MaterialCommunityIcons name={props.icon} size={20} color={colors.mustard} />
      </View>
      <Text style={styles.quickTitle} numberOfLines={1}>
        {props.title}
      </Text>
    </Pressable>
  );
}

function AccountDestination(props: {
  icon: AccountIcon;
  title: string;
  subtitle?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptic.light();
        props.onPress();
      }}
      style={({ pressed }) => [styles.destination, pressed && styles.destinationPressed]}
    >
      <View style={styles.destinationIcon}>
        <MaterialCommunityIcons name={props.icon} size={20} color={colors.mustard} />
      </View>
      <View style={styles.destinationCopy}>
        <Text style={styles.destinationTitle}>{props.title}</Text>
        {props.subtitle ? <Text style={styles.destinationSubtitle}>{props.subtitle}</Text> : null}
      </View>
      <MaterialCommunityIcons name="chevron-right" size={21} color={colors.outline} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: colors.canvas },
  root: { flex: 1, backgroundColor: colors.canvas, justifyContent: 'center' },
  scroll: { paddingHorizontal: space.gutter, gap: space.md },
  pageHeading: { gap: 4 },
  eyebrow: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: colors.mustard,
  },
  headline: {
    fontFamily: fonts.anton,
    fontSize: 30,
    letterSpacing: 0.4,
    color: colors.onSurface,
  },
  body: { fontFamily: fonts.jakarta, fontSize: 14, color: colors.ash, lineHeight: 20 },

  vipCard: {
    gap: 12,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.surface,
    padding: space.md,
  },
  profilePanel: {
    gap: space.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    padding: space.md,
  },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.mustard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontFamily: fonts.anton, fontSize: 22, color: colors.onMustard },
  memberCopy: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.jakartaBold, fontSize: 17, color: colors.onSurface },
  meta: { fontFamily: fonts.jakarta, fontSize: 12, color: colors.ash },
  metaOn: { fontFamily: fonts.jakarta, fontSize: 11.5, color: colors.ok },
  metaWarn: { fontFamily: fonts.jakarta, fontSize: 11.5, color: colors.warn },
  editBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.hairlineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vipStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  readOnlyBox: {
    flex: 1.15,
    gap: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  phoneValue: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { backgroundColor: colors.ok },
  dotOff: { borderWidth: 1, borderColor: colors.warn },
  clubPointsBox: {
    flex: 0.85,
    borderRadius: radius.lg,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: 12,
    justifyContent: 'space-between',
  },
  clubLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 9.5,
    letterSpacing: 0.6,
    color: colors.mustard,
  },
  clubPointsValue: {
    fontFamily: fonts.anton,
    fontSize: 26,
    color: colors.onSurface,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
  },
  clubLink: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
  },

  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickTile: {
    width: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.xl,
    padding: 12,
    minHeight: 56,
  },
  quickIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTitle: {
    flex: 1,
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.onSurface,
  },

  ordersPanel: {
    gap: space.sm,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    padding: space.md,
  },
  panelHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  emptyOrders: { gap: 8, paddingVertical: space.md },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: minTouch,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  label: { fontFamily: fonts.jakartaSemibold, fontSize: 14, color: colors.onSurface },
  amount: {
    fontFamily: fonts.jakartaBold,
    fontSize: 14,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  link: { fontFamily: fonts.jakartaBold, fontSize: 12, color: colors.mustard },

  guestPanel: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    padding: space.lg,
    gap: space.md,
  },
  guestMark: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.mustard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestCopy: { gap: 4 },
  guestTitle: { fontFamily: fonts.jakartaBold, fontSize: 16, color: colors.onSurface },

  menuGroup: { gap: 10 },
  section: {
    fontFamily: fonts.anton,
    fontSize: 18,
    letterSpacing: 0.5,
    color: colors.onSurface,
  },
  destinationList: {
    overflow: 'hidden',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  destination: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    paddingHorizontal: space.md,
    paddingVertical: 10,
  },
  destinationPressed: { backgroundColor: colors.surfaceHigh },
  destinationIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHigh,
  },
  destinationCopy: { flex: 1, minWidth: 0, gap: 2 },
  destinationTitle: { fontFamily: fonts.jakartaSemibold, fontSize: 14, color: colors.onSurface },
  destinationSubtitle: {
    fontFamily: fonts.jakarta,
    fontSize: 12,
    lineHeight: 16,
    color: colors.ash,
  },
  error: { fontFamily: fonts.jakarta, fontSize: 13, color: colors.error },
  logout: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerContainer,
  },
  logoutLabel: { fontFamily: fonts.jakartaBold, fontSize: 13, color: colors.danger },
});
