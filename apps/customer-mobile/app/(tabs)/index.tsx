import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '../../components/app-header';
import { CategoryChips } from '../../components/category-chips';
import { ComboCard } from '../../components/combo-card';
import { DiningContextBanner } from '../../components/dining-context-banner';
import { FloatingMiniCart } from '../../components/floating-mini-cart';
import { HomeHeroSlider } from '../../components/home-hero-slider';
import { HomeReviews } from '../../components/home-reviews';
import { ProductCard } from '../../components/product-card';
import { ScrollToTopFab, useScrollToTop } from '../../components/scroll-to-top';
import { ToastBanner } from '../../components/toast-banner';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '../../components/ui';
import { useCartCount } from '../../components/use-cart-count';
import { formatApiError } from '../../lib/api';
import { authRouteParams } from '../../lib/auth-nav';
import { usePreferredBranchId } from '../../lib/branch-preference';
import { addComboItemsToCart, addProductToCart } from '../../lib/cart';
import { reconcileCategoryRail } from '../../lib/category-rail';
import { haptic } from '../../lib/haptics';
import { fetchStorefrontHome } from '../../lib/home';
import { formatDeliveryWindow } from '../../lib/money';
import type { StorefrontHome } from '../../lib/schemas';
import { trUpper } from '../../lib/text';
import { useCustomerSession } from '../../lib/use-session';
import { colors, fonts, radius, space } from '../../theme';

/**
 * Child index of `<CategoryChips>` inside the home ScrollView:
 *   0: Top error + DiningContextBanner container
 *   1: Hero slider container
 *   2: CategoryChips sticky bar
 */
const CATEGORY_HEADER_INDEX = 2;

export default function HomeRoute() {
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const top = useScrollToTop();
  const session = useCustomerSession();
  const preferredBranchId = usePreferredBranchId();
  const cartCount = useCartCount();

  const [home, setHome] = useState<StorefrontHome | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [rail, setRail] = useState<StorefrontHome['categories'] | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchStorefrontHome({
        categoryId: categoryId ?? undefined,
        branchId: preferredBranchId ?? undefined,
      });
      setHome(data);
      setRail((current) => reconcileCategoryRail(current, data.categories, categoryId !== null));
      setStatus('ready');
      setError(null);
    } catch (err) {
      setError(formatApiError(err));
      setStatus('error');
    }
  }, [categoryId, preferredBranchId]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await fetchStorefrontHome({
          categoryId: categoryId ?? undefined,
          branchId: preferredBranchId ?? undefined,
        });
        if (!alive) return;
        setHome(data);
        setRail((current) => reconcileCategoryRail(current, data.categories, categoryId !== null));
        setStatus('ready');
        setError(null);
      } catch (err) {
        if (!alive) return;
        setError(formatApiError(err));
        setStatus('error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [categoryId, nonce, preferredBranchId]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [toast]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    haptic.light();
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const openCart = useCallback(() => {
    if (session) {
      router.push('/cart');
    } else {
      router.push({ pathname: '/auth', params: authRouteParams('/cart') });
    }
  }, [router, session]);

  const addProduct = useCallback(
    async (productId: string) => {
      const product =
        home?.products.find((item) => item.id === productId) ??
        home?.heroSlides?.find((item) => item.id === productId) ??
        (home?.hero?.id === productId ? home.hero : undefined);
      if (!product) return;
      setBusyId(productId);
      try {
        await addProductToCart({
          productId: product.id,
          unitPriceMinorSnapshot: product.basePriceMinor,
          currencySnapshot: product.currency,
        });
        setToast(`${product.name} sepete eklendi.`);
      } catch (err) {
        setError(formatApiError(err));
      } finally {
        setBusyId(null);
      }
    },
    [home],
  );

  const addCombo = useCallback(async () => {
    if (!home?.combo) return;
    setBusyId(home.combo.id);
    try {
      await addComboItemsToCart(home.combo.items, home.products);
      setToast(`${home.combo.name} sepete eklendi.`);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setBusyId(null);
    }
  }, [home]);

  const locationLabel = home?.branch ? home.branch.name : 'Şube seç';
  const eta = home?.branch
    ? formatDeliveryWindow(
        home.branch.estimatedDeliveryMinutesMin,
        home.branch.estimatedDeliveryMinutesMax,
      )
    : null;
  const activeCategoryName = categoryId
    ? (rail ?? home?.categories ?? []).find((c) => c.id === categoryId)?.name
    : null;

  return (
    <View style={styles.screen}>
      <AppHeader
        showLocation
        locationLabel={locationLabel}
        etaLabel={eta}
        kitchenLiveCount={home?.kitchenLiveCount}
        isAcceptingOrders={home?.branch?.isAcceptingOrders}
      />
      {status === 'loading' && !home ? (
        <View style={styles.padded}>
          <LoadingBlock label="Menü yükleniyor…" />
        </View>
      ) : status === 'error' && !home ? (
        <View style={styles.padded}>
          <ErrorBlock
            title="Menü alınamadı"
            message={error ?? 'Katalog yanıt vermedi.'}
            onRetry={() => {
              setStatus('loading');
              setNonce((n) => n + 1);
            }}
          />
        </View>
      ) : !home ? (
        <View style={styles.padded}>
          <EmptyBlock title="Menü boş" message="Şu an listelenecek ürün yok." />
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          onScroll={top.onScroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={colors.mustard}
              colors={[colors.mustard]}
            />
          }
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: cartCount > 0 ? 104 : 28 },
          ]}
          stickyHeaderIndices={[CATEGORY_HEADER_INDEX]}
        >
          {/* Child 0: Error & Dining context banner (always rendered for stickyHeaderIndices stability) */}
          <View style={styles.topStack}>
            {error ? (
              <View style={styles.gutter}>
                <ErrorBlock
                  title="İşlem tamamlanamadı"
                  message={error}
                  onRetry={() => {
                    setError(null);
                    setNonce((n) => n + 1);
                  }}
                />
              </View>
            ) : null}
            <View style={styles.gutter}>
              <DiningContextBanner />
            </View>
          </View>

          {/* Child 1: Hero Slider container */}
          <View>
            {(home.heroSlides?.length ?? 0) > 0 || home.hero ? (
              <View style={styles.gutter}>
                <HomeHeroSlider
                  key={
                    home.heroSlides?.length
                      ? home.heroSlides.map((slide) => slide.id).join(',')
                      : (home.hero?.id ?? 'empty-vitrine')
                  }
                  products={
                    home.heroSlides?.length ? home.heroSlides : home.hero ? [home.hero] : []
                  }
                  busyId={busyId}
                  onAdd={(productId) => void addProduct(productId)}
                  transitionDurationSeconds={
                    home.heroSliderSettings?.transitionDurationSeconds ?? 5
                  }
                  loop={home.heroSliderSettings?.loop ?? true}
                />
              </View>
            ) : null}
          </View>

          {/* Child 2: Sticky category rail */}
          <CategoryChips
            categories={rail ?? home.categories}
            selectedId={categoryId}
            onSelect={setCategoryId}
          />

          <View style={styles.gutter}>
            <View style={styles.sectionHead}>
              <View style={styles.sectionCopy}>
                <Text style={styles.sectionTitle}>
                  {trUpper(activeCategoryName ?? 'Orijinal Smash Menü')}
                </Text>
                <Text style={styles.sectionSub}>
                  Çıtır dantel kenarlar, tereyağlı brioche ekmeği
                </Text>
              </View>
              <View style={styles.popularPill}>
                <Text style={styles.popularText}>{home.products.length} ürün</Text>
              </View>
            </View>
          </View>

          <View style={styles.gutter}>
            {home.products.length === 0 ? (
              <EmptyBlock title="Bu kategoride ürün yok" message="Başka bir kategori deneyin." />
            ) : (
              <View style={styles.grid}>
                {home.products.map((product) => (
                  <View key={product.id} style={styles.cell}>
                    <ProductCard product={product} />
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={styles.gutter}>
            {home.combo ? (
              <ComboCard
                combo={home.combo}
                busy={busyId === home.combo.id}
                onAdd={() => void addCombo()}
              />
            ) : null}
          </View>

          <View style={styles.gutter}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                haptic.light();
                if (session) {
                  router.push('/account/club');
                } else {
                  router.push({ pathname: '/auth', params: authRouteParams('/account/club') });
                }
              }}
              style={({ pressed }) => [styles.clubCard, pressed && styles.clubCardPressed]}
            >
              <View style={styles.clubIconWrap}>
                <MaterialCommunityIcons name="crown-outline" size={22} color={colors.onMustard} />
              </View>
              <View style={styles.clubCopy}>
                <Text style={styles.clubKicker}>{trUpper('BURGER HOME CLUB')}</Text>
                <Text style={styles.clubTitle}>Her siparişte puan topla & çark çevir</Text>
                <Text style={styles.clubMeta}>
                  {home.socialProof.happyCustomerCount > 0
                    ? `${home.socialProof.happyCustomerCount}+ mutlu misafir`
                    : 'Özel ödüller, hediyeler ve Ateş Çarkı ayrıcalığı'}
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.mustard} />
            </Pressable>
          </View>

          <View style={[styles.gutter, styles.craft]}>
            <CraftCell icon="grill" title="%100 Dana" subtitle="Taze kıyım döş eti" />
            <CraftCell icon="bread-slice" title="Günlük Ekmek" subtitle="Fransız brioche" />
            <CraftCell icon="timer-outline" title="Sıcak & Hızlı" subtitle="Termo-kutu servis" />
          </View>

          <HomeReviews
            reviews={home.reviews}
            averageRatingBps={home.socialProof.averageRatingBps}
            reviewCount={home.socialProof.reviewCount}
          />
        </ScrollView>
      )}

      <ToastBanner
        message={toast}
        actionLabel={toast ? 'Sepete Git' : undefined}
        onAction={toast ? openCart : undefined}
        bottom={cartCount > 0 ? 78 : 16}
      />
      <FloatingMiniCart bottom={12} />
      <ScrollToTopFab visible={top.visible} scrollRef={scrollRef} bottom={cartCount > 0 ? 78 : 16} />
    </View>
  );
}

function CraftCell(props: {
  icon: 'grill' | 'bread-slice' | 'timer-outline';
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.craftCell}>
      <MaterialCommunityIcons name={props.icon} size={22} color={colors.mustard} />
      <Text style={styles.craftTitle}>{props.title}</Text>
      <Text style={styles.craftSub}>{props.subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  scrollView: { flex: 1 },
  padded: { padding: space.gutter },
  scroll: { gap: space.md, paddingTop: space.sm },
  topStack: { gap: space.sm },
  gutter: { paddingHorizontal: space.gutter },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: space.sm,
  },
  sectionCopy: { flex: 1, minWidth: 0 },
  sectionTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 17,
    color: colors.onSurface,
  },
  sectionSub: {
    fontFamily: fonts.jakarta,
    fontSize: 12.5,
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  popularPill: {
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  popularText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { width: '47%', flexGrow: 1, maxWidth: '48.5%' },
  clubCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: space.md,
  },
  clubCardPressed: {
    backgroundColor: colors.surfaceHigh,
  },
  clubIconWrap: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.mustard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clubCopy: { flex: 1, minWidth: 0, gap: 2 },
  clubKicker: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: colors.mustard,
  },
  clubTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 14,
    color: colors.onSurface,
  },
  clubMeta: {
    fontFamily: fonts.jakarta,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  craft: { flexDirection: 'row', gap: space.sm },
  craftCell: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.sm,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  craftTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurface,
    textAlign: 'center',
  },
  craftSub: {
    fontFamily: fonts.jakarta,
    fontSize: 11,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
});
