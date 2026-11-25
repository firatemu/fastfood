import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiError } from '@fastfood/api-client';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FloatingMiniCart } from '../../components/floating-mini-cart';
import { ScrollToTopFab, useScrollToTop } from '../../components/scroll-to-top';
import { ToastBanner } from '../../components/toast-banner';
import { EmptyBlock, ErrorBlock, LoadingBlock, MustardButton } from '../../components/ui';
import { useCartCount } from '../../components/use-cart-count';
import { formatApiError } from '../../lib/api';
import { haptic } from '../../lib/haptics';
import { formatTryMinor } from '../../lib/money';
import { isNegativeTrackerKind } from '../../lib/order-status';
import { fetchMyOrders, reorderOrder } from '../../lib/orders';
import type { CustomerOrder } from '../../lib/schemas';
import { trUpper } from '../../lib/text';
import { formatStorefrontDateTime } from '../../lib/tracking-map';
import { useAuthBootstrap, useCustomerSession } from '../../lib/use-session';
import { colors, fonts, minTouch, radius, space } from '../../theme';

export default function OrdersTabRoute() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const top = useScrollToTop();
  const router = useRouter();
  const session = useCustomerSession();
  const bootstrap = useAuthBootstrap();
  const cartCount = useCartCount();

  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [reorderBusyId, setReorderBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'error' } | null>(null);

  const load = useCallback(() => {
    if (!session) {
      setOrders([]);
      setStatus('idle');
      return;
    }
    setStatus('loading');
    void fetchMyOrders()
      .then((next) => {
        setOrders(next);
        setStatus('ready');
        setError(null);
      })
      .catch((err) => {
        if (
          err instanceof ApiError &&
          (err.status === 401 || err.envelope?.error?.code === 'AUTH_UNAUTHENTICATED')
        ) {
          setOrders([]);
          setStatus('idle');
          return;
        }
        setError(formatApiError(err));
        setStatus('error');
      });
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  async function onReorder(order: CustomerOrder) {
    if (reorderBusyId) return;
    setReorderBusyId(order.id);
    haptic.medium();
    try {
      const result = await reorderOrder(order.id);
      if (result.restoredCount > 0) {
        setToast({
          message:
            result.status === 'partial'
              ? `${result.restoredCount} ürün sepete eklendi (bazı ürünler stok dışı).`
              : `${result.restoredCount} ürün sepetine eklendi.`,
          tone: 'ok',
        });
      } else {
        setToast({
          message: 'Bu siparişteki ürünler şu an siparişe kapalı.',
          tone: 'error',
        });
      }
    } catch (err) {
      setToast({ message: formatApiError(err), tone: 'error' });
    } finally {
      setReorderBusyId(null);
    }
  }

  const activeOrder = useMemo(
    () => orders.find((o) => o.status !== 'DELIVERED' && !isNegativeTrackerKind(o.trackerKind)),
    [orders],
  );
  const otherOrders = useMemo(
    () => (activeOrder ? orders.filter((o) => o.id !== activeOrder.id) : orders),
    [activeOrder, orders],
  );

  if (bootstrap === 'pending') {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <LoadingBlock label="Oturum kontrol ediliyor…" />
      </View>
    );
  }

  if (!session) {
    return (
      <View style={styles.screenRoot}>
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <Text style={styles.headline}>{trUpper('Siparişlerim')}</Text>
        </View>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: space.lg, paddingBottom: cartCount > 0 ? 104 : 28 },
          ]}
        >
          <View style={styles.guestCard}>
            <View style={styles.guestIconCircle}>
              <MaterialCommunityIcons
                name="account-lock-outline"
                size={32}
                color={colors.mustard}
              />
            </View>
            <Text style={styles.guestTitle}>Giriş Yapın</Text>
            <Text style={styles.body}>
              Geçmiş ve aktif siparişlerinizi takip etmek için BURGER HOME hesabınıza giriş yapın.
            </Text>
            <View style={{ width: '100%', marginTop: space.sm }}>
              <MustardButton
                label="Giriş yap / Kayıt ol"
                onPress={() =>
                  router.push({ pathname: '/auth', params: { next: '/(tabs)/orders' } })
                }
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
        <LoadingBlock label="Siparişler yükleniyor…" />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={[styles.root, { paddingTop: insets.top, padding: space.margin }]}>
        <ErrorBlock
          title="Siparişler Alınamadı"
          message={error ?? 'Lütfen tekrar deneyin.'}
          onRetry={load}
        />
      </View>
    );
  }

  return (
    <View style={styles.screenRoot}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.eyebrow}>{trUpper('BURGER HOME')}</Text>
            <Text style={styles.headline}>{trUpper('Siparişlerim')}</Text>
          </View>
          <View style={styles.orderCountBadge}>
            <Text style={styles.orderCountText}>{orders.length} Sipariş</Text>
          </View>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        onScroll={top.onScroll}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: space.md, paddingBottom: cartCount > 0 ? 104 : 32 },
        ]}
      >
        {orders.length === 0 ? (
          <EmptyBlock
            title="Henüz Sipariş Yok"
            message="BURGER HOME'un alevde ızgara burgerlerini keşfetmek için menüye göz at."
            icon="receipt-text-outline"
            actionLabel="Menüye Göz At"
            onAction={() => router.replace('/')}
          />
        ) : (
          <>
            {activeOrder ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  haptic.light();
                  router.push(`/orders/${activeOrder.id}`);
                }}
                style={({ pressed }) => [styles.activeHeroCard, pressed && styles.cardPressed]}
              >
                <View style={styles.row}>
                  <View style={styles.liveTag}>
                    <View style={styles.livePulseDot} />
                    <Text style={styles.liveTagText}>{trUpper('Aktif Sipariş')}</Text>
                  </View>
                  <Text style={styles.activeNumber}>
                    {activeOrder.displayNumber ?? activeOrder.id.slice(0, 8).toUpperCase()}
                  </Text>
                </View>

                <Text style={styles.activeStatus}>
                  {activeOrder.statusLabel ?? activeOrder.status}
                </Text>
                <Text style={styles.meta}>
                  {activeOrder.fulfillmentMode === 'PICKUP' ? 'Gel-Al Şube' : 'Adrese Teslimat'}
                  {activeOrder.branch?.name ? ` · ${activeOrder.branch.name}` : ''}
                </Text>

                {activeOrder.itemSummary ? (
                  <Text style={styles.summary} numberOfLines={2}>
                    {activeOrder.itemSummary}
                  </Text>
                ) : null}

                <View style={styles.activeCtaRow}>
                  <Text style={styles.total}>
                    {activeOrder.finalPayableMinor
                      ? formatTryMinor(
                          activeOrder.finalPayableMinor,
                          activeOrder.currency ?? 'TRY',
                        )
                      : '—'}
                  </Text>
                  <View style={styles.trackPill}>
                    <Text style={styles.trackPillText}>{trUpper('Canlı Takip Et')}</Text>
                    <MaterialCommunityIcons name="arrow-right" size={14} color={colors.onMustard} />
                  </View>
                </View>
              </Pressable>
            ) : null}

            {otherOrders.map((order) => {
              const negative = isNegativeTrackerKind(order.trackerKind);
              const isDelivered = order.status === 'DELIVERED';
              const pickup = order.fulfillmentMode === 'PICKUP';
              const canReorder = Boolean(order.reorderAvailable);
              const busy = reorderBusyId === order.id;

              return (
                <View key={order.id} style={styles.card}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${order.displayNumber ?? order.id} ${order.statusLabel ?? order.status}`}
                    onPress={() => {
                      haptic.light();
                      router.push(`/orders/${order.id}`);
                    }}
                    style={({ pressed }) => [styles.cardPressBody, pressed && styles.cardPressed]}
                  >
                    <View style={styles.row}>
                      <View style={styles.orderNoRow}>
                        <MaterialCommunityIcons
                          name={pickup ? 'shopping' : 'motorbike'}
                          size={18}
                          color={colors.mustard}
                        />
                        <Text style={styles.number}>
                          {order.displayNumber ?? order.id.slice(0, 8).toUpperCase()}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusPill,
                          isDelivered
                            ? styles.statusPillOk
                            : negative
                              ? styles.statusPillDanger
                              : styles.statusPillActive,
                        ]}
                      >
                        {!isDelivered && !negative ? <View style={styles.livePulseDot} /> : null}
                        <Text
                          style={[
                            styles.statusText,
                            isDelivered
                              ? styles.statusTextOk
                              : negative
                                ? styles.statusTextDanger
                                : styles.statusTextActive,
                          ]}
                        >
                          {trUpper(order.statusLabel ?? order.status)}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.meta}>
                      {pickup ? 'Gel-Al Şube' : 'Adrese Teslimat'}
                      {order.branch?.name ? ` · ${order.branch.name}` : ''}
                    </Text>

                    {order.itemSummary ? (
                      <Text style={styles.summary} numberOfLines={2}>
                        {order.itemSummary}
                      </Text>
                    ) : null}

                    <View style={styles.divider} />

                    <View style={styles.row}>
                      <Text style={styles.when}>
                        {order.createdAt ? formatStorefrontDateTime(order.createdAt) : ''}
                      </Text>
                      <View style={styles.priceRow}>
                        {order.finalPayableMinor ? (
                          <Text style={styles.total}>
                            {formatTryMinor(order.finalPayableMinor, order.currency ?? 'TRY')}
                          </Text>
                        ) : null}
                        <MaterialCommunityIcons
                          name="chevron-right"
                          size={20}
                          color={colors.onSurfaceVariant}
                        />
                      </View>
                    </View>
                  </Pressable>

                  {canReorder ? (
                    <View style={styles.reorderFooter}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy || reorderBusyId !== null}
                        onPress={() => void onReorder(order)}
                        style={({ pressed }) => [
                          styles.reorderBtn,
                          pressed && styles.reorderBtnPressed,
                          busy && styles.reorderBtnBusy,
                        ]}
                      >
                        <MaterialCommunityIcons
                          name="replay"
                          size={15}
                          color={colors.onMustard}
                        />
                        <Text style={styles.reorderBtnText}>
                          {trUpper(busy ? 'Sepete Ekleniyor…' : 'Tekrar Sipariş Ver')}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </>
        )}
      </ScrollView>

      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone}
        actionLabel={toast?.tone === 'ok' ? 'Sepete Git' : undefined}
        onAction={toast?.tone === 'ok' ? () => router.push('/cart') : undefined}
        bottom={cartCount > 0 ? 78 : 16}
      />
      <FloatingMiniCart bottom={12} />
      <ScrollToTopFab visible={top.visible} scrollRef={scrollRef} bottom={cartCount > 0 ? 78 : 16} />
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: colors.canvas },
  header: {
    paddingHorizontal: space.gutter,
    paddingBottom: 12,
    backgroundColor: 'rgba(9, 10, 13, 0.98)',
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: colors.mustard,
  },
  root: { flex: 1, backgroundColor: colors.canvas, justifyContent: 'center' },
  scroll: { paddingHorizontal: space.gutter, gap: 12 },
  headline: {
    fontFamily: fonts.anton,
    fontSize: 26,
    color: colors.onSurface,
    letterSpacing: 0.5,
  },
  orderCountBadge: {
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  orderCountText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  body: { fontFamily: fonts.jakarta, fontSize: 14, color: colors.ash, lineHeight: 20, textAlign: 'center' },
  guestCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.xl,
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.hairlineBright,
  },
  guestIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  guestTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 18,
    color: colors.onSurface,
  },

  activeHeroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.md,
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.mustard,
  },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.goldSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  liveTagText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 0.6,
    color: colors.mustard,
  },
  activeNumber: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.onSurfaceVariant,
  },
  activeStatus: {
    fontFamily: fonts.anton,
    fontSize: 22,
    color: colors.onSurface,
  },
  activeCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  trackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.mustard,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  trackPillText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onMustard,
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairlineBright,
    overflow: 'hidden',
  },
  cardPressBody: {
    padding: space.md,
    gap: 8,
    minHeight: minTouch,
  },
  cardPressed: {
    backgroundColor: colors.surfaceHigh,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  orderNoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  number: { fontFamily: fonts.jakartaBold, fontSize: 15, color: colors.onSurface },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  statusPillOk: {
    backgroundColor: colors.okContainer,
    borderColor: colors.okBorder,
  },
  statusPillDanger: {
    backgroundColor: colors.dangerContainer,
    borderColor: colors.dangerBorder,
  },
  statusPillActive: {
    backgroundColor: colors.mustardBloom,
    borderColor: colors.mustardGlow,
  },
  livePulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.mustard,
  },
  statusText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  statusTextOk: { color: colors.ok },
  statusTextDanger: { color: colors.danger },
  statusTextActive: { color: colors.mustard },
  meta: { fontFamily: fonts.jakarta, fontSize: 12, color: colors.onSurfaceVariant },
  summary: { fontFamily: fonts.jakarta, fontSize: 13, color: colors.onSurface, lineHeight: 18 },
  divider: {
    height: 1,
    backgroundColor: colors.hairline,
    marginVertical: 2,
  },
  when: { fontFamily: fonts.jakarta, fontSize: 12, color: colors.onSurfaceVariant },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  total: {
    fontFamily: fonts.jakartaBold,
    fontSize: 15,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  reorderFooter: {
    paddingHorizontal: space.md,
    paddingBottom: space.md,
    paddingTop: 2,
  },
  reorderBtn: {
    minHeight: 38,
    borderRadius: radius.md,
    backgroundColor: colors.mustard,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  reorderBtnPressed: {
    backgroundColor: colors.mustardPressed,
  },
  reorderBtnBusy: {
    opacity: 0.55,
  },
  reorderBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11.5,
    letterSpacing: 0.4,
    color: colors.onMustard,
  },
});
