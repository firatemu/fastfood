import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FloatingMiniCart } from '../../components/floating-mini-cart';
import { ScrollToTopFab, useScrollToTop } from '../../components/scroll-to-top';
import { ToastBanner } from '../../components/toast-banner';
import { ErrorBlock, LoadingBlock } from '../../components/ui';
import { useCartCount } from '../../components/use-cart-count';
import { formatApiError } from '../../lib/api';
import { usePreferredBranchId } from '../../lib/branch-preference';
import { addComboItemsToCart } from '../../lib/cart';
import { fetchPublicDeals } from '../../lib/content';
import { setStoredCouponCode } from '../../lib/coupon-store';
import { haptic } from '../../lib/haptics';
import { fetchStorefrontHome } from '../../lib/home';
import { formatTryMinor } from '../../lib/money';
import type { PublicDeal, StorefrontHome } from '../../lib/schemas';
import { cleanDescription, formatCountdownHms, trUpper } from '../../lib/text';
import { useCustomerSession } from '../../lib/use-session';
import { colors, fonts, minTouch, radius, space } from '../../theme';

type DealFilter = 'all' | 'combo' | 'cart' | 'takeaway';
type HomeCombo = NonNullable<StorefrontHome['combo']>;

function percentFromBps(bps: number | null | undefined): number | null {
  if (bps == null) return null;
  return bps % 100 === 0 ? bps / 100 : Number((bps / 100).toFixed(1));
}

function dealBucket(kind: string): Exclude<DealFilter, 'all' | 'combo'> {
  return kind === 'DELIVERY_FEE_WAIVER' ? 'takeaway' : 'cart';
}

function dealKindLabel(kind: string): string {
  switch (kind) {
    case 'PERCENT_CART':
      return 'Sepet İndirimi';
    case 'FIXED_CART_MINOR':
      return 'Sepet Kuponu';
    case 'DELIVERY_FEE_WAIVER':
      return 'Teslimat Avantajı';
    default:
      return 'Kampanya';
  }
}

function dealKindIcon(kind: string): keyof typeof MaterialCommunityIcons.glyphMap {
  switch (kind) {
    case 'PERCENT_CART':
      return 'brightness-percent';
    case 'FIXED_CART_MINOR':
      return 'ticket-percent';
    case 'DELIVERY_FEE_WAIVER':
      return 'moped';
    default:
      return 'tag';
  }
}

function dealValue(deal: PublicDeal): { kicker: string; value: string } {
  const pct = percentFromBps(deal.discountPercentBps);
  const min = BigInt(deal.minMerchandiseMinor) > 0n;
  if (deal.kind === 'PERCENT_CART' && pct != null) {
    return {
      kicker: min
        ? `Alt Limit: ${formatTryMinor(deal.minMerchandiseMinor, 'TRY')}`
        : 'Tüm Menülerde',
      value: `%${pct} İNDİRİM`,
    };
  }
  if (deal.kind === 'FIXED_CART_MINOR' && deal.discountMinor) {
    return {
      kicker: min
        ? `Alt Limit: ${formatTryMinor(deal.minMerchandiseMinor, 'TRY')}`
        : 'Sepette anında',
      value: `−${formatTryMinor(deal.discountMinor, 'TRY')} NET`,
    };
  }
  if (deal.kind === 'DELIVERY_FEE_WAIVER') {
    return { kicker: 'Teslimatta', value: 'ÜCRETSİZ' };
  }
  return { kicker: deal.discountSummary, value: deal.headline };
}

function dealBadge(deal: PublicDeal): string {
  const pct = percentFromBps(deal.discountPercentBps);
  if (deal.firstOrderOnly) return 'Yalnızca İlk Sipariş';
  if (deal.kind === 'PERCENT_CART' && pct != null) return `−%${pct} İndirimli`;
  if (deal.kind === 'FIXED_CART_MINOR' && deal.discountMinor) {
    return `−${formatTryMinor(deal.discountMinor, 'TRY')}`;
  }
  if (deal.kind === 'DELIVERY_FEE_WAIVER') return 'Daimi Teslimat Avantajı';
  return dealKindLabel(deal.kind);
}

function splitComboName(name: string): [string, string] {
  const idx = name.indexOf(':');
  if (idx === -1) return [name, ''];
  return [name.slice(0, idx + 1), name.slice(idx + 1).trim()];
}

export default function DealsTabRoute() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const top = useScrollToTop();
  const session = useCustomerSession();
  const preferredBranchId = usePreferredBranchId();
  const cartCount = useCartCount();

  const [deals, setDeals] = useState<PublicDeal[]>([]);
  const [home, setHome] = useState<StorefrontHome | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<DealFilter>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [comboBusy, setComboBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    setStatus('loading');
    void (async () => {
      try {
        const [list, payload] = await Promise.all([
          fetchPublicDeals(),
          fetchStorefrontHome({ branchId: preferredBranchId ?? undefined }),
        ]);
        setDeals(list);
        setHome(payload);
        setStatus('ready');
        setError(null);
      } catch (err) {
        setError(formatApiError(err));
        setStatus('error');
      }
    })();
  }, [preferredBranchId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [toast]);

  const copyCode = useCallback((code: string) => {
    haptic.light();
    setStoredCouponCode(code);
    setCopiedCode(code);
    void Clipboard.setStringAsync(code).then(() => {
      setToast(`"${code}" kodu kopyalandı!`);
    });
  }, []);

  const combo = home?.combo ?? null;
  const cartDeals = useMemo(() => deals.filter((d) => dealBucket(d.kind) === 'cart'), [deals]);
  const takeawayDeals = useMemo(
    () => deals.filter((d) => dealBucket(d.kind) === 'takeaway'),
    [deals],
  );
  const comboCount = combo ? 1 : 0;
  const visibleDeals =
    filter === 'cart' ? cartDeals : filter === 'takeaway' ? takeawayDeals : deals;
  const showCombo = Boolean(combo) && (filter === 'all' || filter === 'combo');
  const showGrid = filter !== 'combo';
  const empty = !showCombo && visibleDeals.length === 0;

  const addCombo = useCallback(async () => {
    if (!combo || !home || combo.expired) return;
    setComboBusy(true);
    haptic.medium();
    try {
      await addComboItemsToCart(combo.items, home.products);
      setToast(`${combo.name} sepetine eklendi.`);
    } catch (err) {
      setToast(formatApiError(err));
    } finally {
      setComboBusy(false);
    }
  }, [combo, home]);

  if (status === 'loading' && !home) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <LoadingBlock label="Fırsatlar yükleniyor…" />
      </View>
    );
  }
  if (status === 'error' && !home) {
    return (
      <View style={[styles.screen, styles.padded, { paddingTop: insets.top + 20 }]}>
        <ErrorBlock title="Fırsatlar yüklenemedi" message={error ?? ''} onRetry={load} />
      </View>
    );
  }

  const tabs: Array<{ id: DealFilter; label: string; count: number }> = [
    { id: 'all', label: 'Tümü', count: deals.length + comboCount },
    { id: 'combo', label: 'Kombom', count: comboCount },
    { id: 'cart', label: 'Kuponlar', count: cartDeals.length },
    { id: 'takeaway', label: 'Teslimat', count: takeawayDeals.length },
  ];

  return (
    <View style={styles.screen}>
      <View style={[styles.tabHeader, { paddingTop: insets.top + 12 }]}>
        <View style={styles.tabHeaderRow}>
          <View>
            <Text style={styles.tabEyebrow}>{trUpper('BURGER HOME')}</Text>
            <Text style={styles.tabHeadline}>{trUpper('İndirimler & Fırsatlar')}</Text>
          </View>
          <View style={styles.countPill}>
            <MaterialCommunityIcons name="fire" size={14} color={colors.flame} />
            <Text style={styles.countPillText}>{deals.length + comboCount} Fırsat</Text>
          </View>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        onScroll={top.onScroll}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: cartCount > 0 ? 102 : 28 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={styles.heroLede}>
            Ateşte mühürlenmiş gurme kombolar, sepette anında geçerli indirim kuponları ve
            ücretsiz teslimat fırsatları.
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic.light();
            if (session) {
              router.push('/account/spin');
            } else {
              router.push({ pathname: '/auth', params: { next: '/account/spin' } });
            }
          }}
          style={({ pressed }) => [styles.spinBanner, pressed && styles.spinBannerPressed]}
        >
          <View style={styles.spinIconBox}>
            <MaterialCommunityIcons name="creation" size={20} color={colors.onMustard} />
          </View>
          <View style={styles.spinCopy}>
            <Text style={styles.spinKicker}>{trUpper('Ateş Çarkı & Club')}</Text>
            <Text style={styles.spinTitle}>Çarkı çevir, sürpriz kuponları kap</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={colors.mustard} />
        </Pressable>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
        >
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="button"
                onPress={() => {
                  haptic.light();
                  setFilter(tab.id);
                }}
                style={[styles.tab, active ? styles.tabActive : null]}
              >
                <Text style={[styles.tabText, active ? styles.tabTextActive : null]}>
                  {trUpper(`${tab.label} (${tab.count})`)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {showCombo && combo ? (
          <ComboSpotlight
            combo={combo}
            now={now}
            busy={comboBusy}
            onAdd={() => void addCombo()}
            onCustomize={() => {
              const first = combo.items[0];
              if (first) router.push(`/products/${first.productId}`);
              else router.push('/');
            }}
          />
        ) : null}

        <View style={styles.sectionHead}>
          <Text style={styles.sectionKicker}>{trUpper('Avantajlı Fırsat Listesi')}</Text>
          <Text style={styles.sectionTitle}>{trUpper('Güncel İndirim & Kampanyalar')}</Text>
          <Text style={styles.sectionMeta}>
            Toplam {showGrid ? visibleDeals.length : comboCount} aktif kampanya listeleniyor
          </Text>
        </View>

        {empty ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{trUpper('Bu kategoride aktif fırsat yok')}</Text>
            <Text style={styles.emptyBody}>Yeni kampanyalar yolda — menüden göz atabilirsin.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/')}
              style={styles.emptyCta}
            >
              <Text style={styles.emptyCtaText}>{trUpper('Menüye Git')}</Text>
            </Pressable>
          </View>
        ) : showGrid ? (
          visibleDeals.map((deal) => (
            <DealCard
              key={deal.id}
              deal={deal}
              copiedCode={copiedCode}
              onCopy={copyCode}
              onUse={(code) => {
                copyCode(code);
                router.push('/cart');
              }}
              onMenu={() => router.push('/')}
            />
          ))
        ) : null}

        <HowToSection />
      </ScrollView>

      <ToastBanner
        message={toast}
        actionLabel={toast ? 'Sepete Git' : undefined}
        onAction={toast ? () => router.push('/cart') : undefined}
        bottom={cartCount > 0 ? 78 : 16}
      />
      <FloatingMiniCart bottom={12} />
      <ScrollToTopFab visible={top.visible} scrollRef={scrollRef} bottom={cartCount > 0 ? 78 : 18} />
    </View>
  );
}

function ComboSpotlight(props: {
  combo: HomeCombo;
  now: number;
  busy: boolean;
  onAdd: () => void;
  onCustomize: () => void;
}): ReactElement {
  const { combo, now, busy, onAdd, onCustomize } = props;
  const [lead, rest] = splitComboName(combo.name);
  const remaining = formatCountdownHms(combo.endsAt, now);
  const features =
    combo.items.length > 0
      ? combo.items.slice(0, 3).map((item) => ({
          title: item.name,
          subtitle: `${item.quantity} adet`,
        }))
      : [
          { title: 'Ateşte Mühürlü', subtitle: '%100 Dana Döş' },
          { title: 'Termal Garanti', subtitle: 'Sıcak Kutu Teslimatı' },
          { title: 'Şef Sosu Dahil', subtitle: 'Ev Yapımı Sos' },
        ];

  return (
    <View style={styles.spotlight}>
      <View style={styles.spotlightMedia}>
        {combo.imageUrl ? (
          <Image
            source={{ uri: combo.imageUrl }}
            style={styles.spotlightImage}
            contentFit="contain"
          />
        ) : (
          <View style={styles.spotlightFallback}>
            <MaterialCommunityIcons name="food" size={48} color={colors.mustard} />
          </View>
        )}
        <View style={styles.spotlightStamp}>
          <MaterialCommunityIcons name="fire" size={14} color={colors.mustard} />
          <Text style={styles.spotlightStampText}>{trUpper('Haftanın Favorisi')}</Text>
        </View>
      </View>
      <View style={styles.spotlightBody}>
        <View style={styles.pillRow}>
          <View style={styles.goldPill}>
            <Text style={styles.goldPillText}>{trUpper('Günün Yıldız Kombosu')}</Text>
          </View>
          {combo.savingsPercent != null ? (
            <View style={styles.flamePill}>
              <Text style={styles.flamePillText}>{trUpper(`%${combo.savingsPercent} Avantaj`)}</Text>
            </View>
          ) : null}
        </View>
        {remaining ? (
          <Text style={styles.countdown}>
            {combo.expired ? 'SÜRESİ DOLDU' : `KALAN SÜRE: ${remaining}`}
          </Text>
        ) : null}
        <Text style={styles.spotlightTitle}>
          {lead}
          {rest ? (
            <Text style={styles.spotlightTitleAccent}>
              {'\n'}
              {rest}
            </Text>
          ) : null}
        </Text>
        {combo.description ? (
          <Text style={styles.spotlightBodyText}>{cleanDescription(combo.description)}</Text>
        ) : null}
        <View style={styles.featureRow}>
          {features.map((f) => (
            <View key={f.title} style={styles.feature}>
              <Text style={styles.featureTitle}>{trUpper(f.title)}</Text>
              <Text style={styles.featureSub}>{f.subtitle}</Text>
            </View>
          ))}
        </View>
        <View style={styles.priceRow}>
          <View>
            {combo.compareAtMinor ? (
              <Text style={styles.compare}>
                {formatTryMinor(combo.compareAtMinor, combo.currency)}
              </Text>
            ) : null}
            <Text style={styles.price}>
              {formatTryMinor(combo.bundlePriceMinor, combo.currency)}
            </Text>
          </View>
          {combo.savingsPercent != null ? (
            <View style={styles.saveBadge}>
              <Text style={styles.saveBadgeText}>%{combo.savingsPercent} TASARRUF</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.ctaRow}>
          <Pressable
            accessibilityRole="button"
            disabled={busy || combo.expired}
            onPress={onAdd}
            style={[styles.ctaPrimary, busy ? styles.ctaDisabled : null]}
          >
            <MaterialCommunityIcons name="shopping" size={16} color={colors.onMustard} />
            <Text style={styles.ctaPrimaryText}>
              {trUpper(
                combo.expired ? 'Süresi doldu' : busy ? 'Ekleniyor…' : 'Tek Tıkla Sepete Ekle',
              )}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onCustomize} style={styles.ctaGhost}>
            <Text style={styles.ctaGhostText}>{trUpper('Özelleştir')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function DealCard(props: {
  deal: PublicDeal;
  copiedCode: string | null;
  onCopy: (code: string) => void;
  onUse: (code: string) => void;
  onMenu: () => void;
}): ReactElement {
  const { deal, copiedCode, onCopy, onUse, onMenu } = props;
  const value = dealValue(deal);
  const automatic = !deal.code;
  const copied = copiedCode === deal.code;

  return (
    <View style={styles.card} accessibilityLabel={deal.headline}>
      <View style={styles.cardMedia}>
        <MaterialCommunityIcons
          name={dealKindIcon(deal.kind)}
          size={40}
          color="rgba(254,179,0,0.4)"
        />
        <View style={styles.cardBadge}>
          <Text style={styles.cardBadgeText}>{trUpper(dealBadge(deal))}</Text>
        </View>
        <View style={styles.cardChip}>
          <Text style={styles.cardChipText}>
            {trUpper(automatic ? 'Kod Gerekmez' : dealKindLabel(deal.kind))}
          </Text>
        </View>
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle}>{trUpper(deal.headline)}</Text>
        <Text style={styles.cardDesc}>{deal.description ?? deal.discountSummary}</Text>
        {deal.code ? (
          <View style={styles.codeStrip}>
            <View>
              <Text style={styles.codeLabel}>{trUpper('Kupon Kodu')}</Text>
              <Text style={styles.codeValue}>{deal.code}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => onCopy(deal.code as string)}
              style={styles.copyBtn}
            >
              <MaterialCommunityIcons
                name={copied ? 'check' : 'content-copy'}
                size={14}
                color={colors.onSurface}
              />
              <Text style={styles.copyBtnText}>{trUpper(copied ? 'Kopyalandı' : 'Kopyala')}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.autoStrip}>
            <MaterialCommunityIcons name="check-circle" size={16} color={colors.mustard} />
            <Text style={styles.autoStripText}>{trUpper('Ödeme adımında otomatik uygulanır')}</Text>
          </View>
        )}
        <View style={styles.cardFooter}>
          <View>
            <Text style={styles.cardKicker}>{trUpper(value.kicker)}</Text>
            <Text style={styles.cardValue}>{value.value}</Text>
          </View>
          {deal.code ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onUse(deal.code as string)}
              style={styles.useBtn}
            >
              <Text style={styles.useBtnText}>{trUpper('Kodu Kullan')}</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" onPress={onMenu} style={styles.menuBtn}>
              <Text style={styles.menuBtnText}>{trUpper('Menüye Git')}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

function HowToSection(): ReactElement {
  const steps = [
    {
      n: 'ADIM 01',
      title: 'Kampanyanı Seç & Kopyala',
      body: 'Listeden fırsatı belirle ve kupon kodunun yanındaki Kopyala butonuna dokun.',
    },
    {
      n: 'ADIM 02',
      title: 'Sepet Sayfasına Yapıştır',
      body: 'Sepette Promosyon / İndirim Kodu alanına kodu gir ve Uygula’ya bas.',
    },
    {
      n: 'ADIM 03',
      title: 'Sıcak & Hızlı Teslim Al',
      body: 'İndirim anında toplamdan düşer; kurye 25-35 dakikada siparişi kapına getirir.',
    },
  ];
  return (
    <View style={styles.how}>
      <Text style={styles.howKicker}>{trUpper('Hızlı Rehber')}</Text>
      <Text style={styles.howTitle}>{trUpper('Kupon Kodu Nasıl Kullanılır?')}</Text>
      {steps.map((s) => (
        <View key={s.n} style={styles.howStep}>
          <Text style={styles.howStepN}>{s.n}</Text>
          <Text style={styles.howStepTitle}>{trUpper(s.title)}</Text>
          <Text style={styles.howStepBody}>{s.body}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  padded: { padding: space.gutter },
  scroll: { paddingBottom: space.xl, gap: space.md },

  tabHeader: {
    paddingHorizontal: space.gutter,
    paddingBottom: 12,
    backgroundColor: 'rgba(9, 10, 13, 0.98)',
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  tabHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  tabEyebrow: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: colors.mustard,
  },
  tabHeadline: {
    fontFamily: fonts.anton,
    fontSize: 26,
    color: colors.onSurface,
    letterSpacing: 0.4,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairlineBright,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  countPillText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurface,
  },

  hero: {
    paddingHorizontal: space.gutter,
    paddingTop: space.sm,
  },
  heroLede: {
    fontFamily: fonts.jakarta,
    fontSize: 14,
    lineHeight: 21,
    color: colors.onSurfaceVariant,
  },

  spinBanner: {
    marginHorizontal: space.gutter,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderRadius: radius.xl,
    padding: 12,
  },
  spinBannerPressed: {
    backgroundColor: colors.surfaceHigh,
  },
  spinIconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.mustard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinCopy: { flex: 1, minWidth: 0 },
  spinKicker: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 0.8,
    color: colors.mustard,
  },
  spinTitle: {
    fontFamily: fonts.jakartaSemibold,
    fontSize: 13,
    color: colors.onSurface,
  },

  tabs: { paddingHorizontal: space.gutter, gap: 8 },
  tab: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    justifyContent: 'center',
  },
  tabActive: { backgroundColor: colors.mustard, borderColor: colors.mustardGlow },
  tabText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    letterSpacing: 0.4,
    color: colors.onSurface,
  },
  tabTextActive: { color: colors.onMustard },

  spotlight: {
    marginHorizontal: space.gutter,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairlineBright,
    overflow: 'hidden',
  },
  spotlightMedia: {
    margin: 10,
    height: 190,
    borderRadius: radius.lg,
    backgroundColor: colors.pedestal,
    padding: 12,
    overflow: 'hidden',
  },
  spotlightImage: { width: '100%', height: '100%' },
  spotlightFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  spotlightStamp: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.glassDark,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  spotlightStampText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.mustard,
    letterSpacing: 0.6,
  },
  spotlightBody: { paddingHorizontal: space.md, paddingBottom: space.md, gap: 10 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  goldPill: {
    backgroundColor: colors.goldSoft,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  goldPillText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.mustard,
    letterSpacing: 0.6,
  },
  flamePill: {
    backgroundColor: colors.emberSoft,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  flamePillText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.flame,
    letterSpacing: 0.6,
  },
  countdown: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.mustard,
    letterSpacing: 0.6,
    fontVariant: ['tabular-nums'],
  },
  spotlightTitle: {
    fontFamily: fonts.anton,
    fontSize: 26,
    lineHeight: 30,
    color: colors.onSurface,
  },
  spotlightTitleAccent: { color: colors.mustard },
  spotlightBodyText: {
    fontFamily: fonts.jakarta,
    fontSize: 13,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
  },
  featureRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  feature: {
    flexGrow: 1,
    minWidth: '30%',
    backgroundColor: colors.surfaceLow,
    borderRadius: radius.md,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  featureTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.onSurface,
  },
  featureSub: { fontFamily: fonts.jakarta, fontSize: 10, color: colors.ash, marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  compare: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.ash,
    textDecorationLine: 'line-through',
    fontVariant: ['tabular-nums'],
  },
  price: {
    fontFamily: fonts.anton,
    fontSize: 28,
    color: colors.mustard,
    lineHeight: 32,
    fontVariant: ['tabular-nums'],
  },
  saveBadge: {
    backgroundColor: colors.flame,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  saveBadgeText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.white,
    letterSpacing: 0.5,
  },
  ctaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ctaPrimary: {
    flex: 1,
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.mustard,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  ctaDisabled: { opacity: 0.5 },
  ctaPrimaryText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.onMustard,
    letterSpacing: 0.4,
  },
  ctaGhost: {
    minHeight: minTouch,
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  ctaGhostText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.onSurface,
  },

  sectionHead: { paddingHorizontal: space.gutter, gap: 3 },
  sectionKicker: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.flame,
    letterSpacing: 0.8,
  },
  sectionTitle: {
    fontFamily: fonts.anton,
    fontSize: 22,
    color: colors.onSurface,
  },
  sectionMeta: { fontFamily: fonts.jakarta, fontSize: 13, color: colors.ash },

  card: {
    marginHorizontal: space.gutter,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
  cardMedia: {
    height: 118,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: colors.flame,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cardBadgeText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.white,
  },
  cardChip: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    backgroundColor: colors.glassDark,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  cardChipText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.mustard,
  },
  cardBody: { padding: space.md, gap: 10 },
  cardTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 17,
    color: colors.onSurface,
  },
  cardDesc: {
    fontFamily: fonts.jakarta,
    fontSize: 13,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
  },
  codeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceLowest,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 10,
  },
  codeLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 9,
    color: colors.ash,
    letterSpacing: 0.6,
  },
  codeValue: {
    fontFamily: fonts.anton,
    fontSize: 18,
    color: colors.mustard,
    letterSpacing: 2,
    marginTop: 2,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  copyBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.onSurface,
  },
  autoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceLowest,
    borderRadius: radius.md,
    padding: 10,
  },
  autoStripText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurface,
    flex: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardKicker: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.ash,
  },
  cardValue: {
    fontFamily: fonts.anton,
    fontSize: 22,
    color: colors.mustard,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  useBtn: {
    minHeight: minTouch,
    backgroundColor: colors.mustard,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  useBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onMustard,
  },
  menuBtn: {
    minHeight: minTouch,
    backgroundColor: colors.flame,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  menuBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.white,
  },

  empty: {
    marginHorizontal: space.gutter,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.lg,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  emptyTitle: {
    fontFamily: fonts.anton,
    fontSize: 18,
    color: colors.onSurface,
    textAlign: 'center',
  },
  emptyBody: { fontFamily: fonts.jakarta, fontSize: 13, color: colors.ash, textAlign: 'center' },
  emptyCta: {
    minHeight: minTouch,
    backgroundColor: colors.mustard,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  emptyCtaText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.onMustard,
  },

  how: {
    marginTop: space.xs,
    marginHorizontal: space.gutter,
    backgroundColor: colors.surfaceLow,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: space.md,
    gap: 10,
  },
  howKicker: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  howTitle: {
    fontFamily: fonts.anton,
    fontSize: 20,
    color: colors.onSurface,
    textAlign: 'center',
  },
  howStep: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.md,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  howStepN: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
    letterSpacing: 0.8,
  },
  howStepTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 15,
    color: colors.onSurface,
  },
  howStepBody: {
    fontFamily: fonts.jakarta,
    fontSize: 13,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
  },
});
