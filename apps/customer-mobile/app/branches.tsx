import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { StackHeader } from '../components/stack-header';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '../components/ui';
import { formatApiError } from '../lib/api';
import {
  extractBranchCity,
  formatTrCityLabel,
  haversineKm,
  isBranchOpenNow,
} from '../lib/branch-locator';
import { setPreferredBranchId, usePreferredBranchId } from '../lib/branch-preference';
import { fetchContentBySlug, fetchCustomerBranches } from '../lib/content';
import {
  deviceLocationMessage,
  getDeviceLocation,
  type DeviceLocationPoint,
} from '../lib/device-location';
import { haptic } from '../lib/haptics';
import { groupOperatingHours } from '../lib/hours';
import { formatDeliveryWindow } from '../lib/money';
import type { CustomerBranch, StorefrontContent } from '../lib/schemas';
import { trUpper } from '../lib/text';
import { colors, fonts, hitSlop, minTouch, radius, space } from '../theme';

const CITY_ORDER = ['ADANA', 'OSMANİYE', 'GAZİANTEP', 'MERSİN', 'İSTANBUL'] as const;
type FulfillmentFilter = 'ALL' | 'OPEN' | 'DELIVERY' | 'PICKUP';

function mapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

function fulfillmentChip(b: CustomerBranch): {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
} {
  if (!b.isAcceptingOrders) return { label: 'Şu an kapalı', icon: 'clock-alert-outline' };
  const delivery = b.deliveryEnabled !== false;
  const pickup = b.pickupEnabled !== false;
  if (delivery && pickup) return { label: 'Teslimat + Gel-al', icon: 'moped' };
  if (delivery) return { label: 'Yalnız Teslimat', icon: 'moped' };
  if (pickup) return { label: 'Yalnız Gel-al', icon: 'storefront-outline' };
  return { label: 'Hizmet dışı', icon: 'cancel' };
}

export default function BranchesRoute(): ReactElement {
  const router = useRouter();
  const preferredBranchId = usePreferredBranchId();
  const [branches, setBranches] = useState<CustomerBranch[]>([]);
  const [story, setStory] = useState<StorefrontContent | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [activeCity, setActiveCity] = useState<string>('TÜMÜ');
  const [fulfillmentFilter, setFulfillmentFilter] = useState<FulfillmentFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [userPoint, setUserPoint] = useState<DeviceLocationPoint | null>(null);
  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  const load = useCallback(() => {
    setStatus('loading');
    void (async () => {
      try {
        const [list, hikaye] = await Promise.all([
          fetchCustomerBranches(),
          fetchContentBySlug('hikaye').catch(() => null),
        ]);
        setBranches(list);
        setStory(hikaye);
        setStatus('ready');
        setError(null);
      } catch (err) {
        setError(formatApiError(err));
        setStatus('error');
      }
    })();
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function requestNearestSort() {
    if (locBusy) return;
    haptic.light();
    if (userPoint) {
      setUserPoint(null);
      setLocError(null);
      return;
    }
    setLocBusy(true);
    setLocError(null);
    try {
      const point = await getDeviceLocation();
      setUserPoint(point);
    } catch (err) {
      setLocError(deviceLocationMessage(err));
    } finally {
      setLocBusy(false);
    }
  }

  async function selectBranchForOrder(branchId: string) {
    haptic.medium();
    await setPreferredBranchId(branchId);
    router.replace('/(tabs)');
  }

  const grouped = useMemo(() => {
    const m = new Map<string, CustomerBranch[]>();
    for (const b of branches) {
      const c = extractBranchCity(b.addressLine) || 'DİĞER';
      const arr = m.get(c) ?? [];
      arr.push(b);
      m.set(c, arr);
    }
    return m;
  }, [branches]);

  const cityOptions = useMemo(() => {
    const out: Array<{ key: string; label: string; count: number }> = [
      { key: 'TÜMÜ', label: 'Tümü', count: branches.length },
    ];
    for (const c of CITY_ORDER) {
      const items = grouped.get(c);
      if (items) {
        out.push({
          key: c,
          label: formatTrCityLabel(c),
          count: items.length,
        });
      }
    }
    for (const [city, items] of grouped.entries()) {
      if (!CITY_ORDER.includes(city as (typeof CITY_ORDER)[number])) {
        out.push({
          key: city,
          label: formatTrCityLabel(city),
          count: items.length,
        });
      }
    }
    return out;
  }, [grouped, branches.length]);

  const visible = useMemo(() => {
    const base = activeCity === 'TÜMÜ' ? branches : (grouped.get(activeCity) ?? []);
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    const filtered = base.filter((branch) => {
      if (q) {
        const hay = `${branch.name} ${branch.addressLine}`.toLocaleLowerCase('tr-TR');
        if (!hay.includes(q)) return false;
      }
      if (fulfillmentFilter === 'OPEN') {
        return isBranchOpenNow(branch).open;
      }
      if (fulfillmentFilter === 'DELIVERY') {
        return branch.isAcceptingOrders && branch.deliveryEnabled !== false;
      }
      if (fulfillmentFilter === 'PICKUP') {
        return branch.isAcceptingOrders && branch.pickupEnabled !== false;
      }
      return true;
    });

    return filtered
      .map((branch) => ({
        branch,
        openStatus: isBranchOpenNow(branch),
        distanceKm:
          userPoint && typeof branch.latitude === 'number' && typeof branch.longitude === 'number'
            ? haversineKm(userPoint.latitude, userPoint.longitude, branch.latitude, branch.longitude)
            : null,
      }))
      .sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        return Number(b.openStatus.open) - Number(a.openStatus.open);
      });
  }, [activeCity, branches, fulfillmentFilter, grouped, searchQuery, userPoint]);

  const cityCount = grouped.size;
  const openCount = branches.filter((b) => isBranchOpenNow(b).open).length;

  return (
    <View style={styles.screen}>
      <StackHeader title="Şubeler" />
      {status === 'loading' ? <LoadingBlock label="Şubeler yükleniyor…" /> : null}
      {status === 'error' ? (
        <View style={styles.padded}>
          <ErrorBlock title="Şubeler yüklenemedi" message={error ?? ''} onRetry={load} />
        </View>
      ) : null}
      {status === 'ready' ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
          <View style={styles.hero}>
            <View style={styles.eyebrowRow}>
              <View style={styles.eyebrowLine} />
              <Text style={styles.eyebrow}>{trUpper('Şubeler & Ağımız')}</Text>
            </View>
            <Text style={styles.heroTitle}>
              {trUpper(story?.title ?? 'BURGER HOME')}
              {'\n'}
              <Text style={styles.heroTitleAccent}>{trUpper('Şube Bulucu')}</Text>
            </Text>
            <Text style={styles.heroBody}>
              {story?.body ??
                'Türkiye genelinde yayılan Burger Home şubelerimizde aynı lezzet standardı, aynı döküm ızgara tekniği.'}
            </Text>
          </View>

          <View style={styles.metaPanel}>
            <Text style={styles.metaBig}>{String(branches.length).padStart(2, '0')}</Text>
            <View style={styles.metaRows}>
              <MetaRow label="Şube" value={branches.length} />
              <MetaRow label="Şehir" value={cityCount} />
              <MetaRow label="Şu An Açık" value={openCount} />
            </View>
          </View>

          <View style={styles.locatorControls}>
            <View style={styles.searchBox}>
              <MaterialCommunityIcons name="magnify" size={18} color={colors.onSurfaceVariant} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Şube, semt veya şehir ara…"
                placeholderTextColor={colors.ash}
                style={styles.searchInput}
                accessibilityLabel="Şube ara"
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={hitSlop}
                  onPress={() => setSearchQuery('')}
                >
                  <MaterialCommunityIcons
                    name="close-circle"
                    size={18}
                    color={colors.onSurfaceVariant}
                  />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filterRow}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pillBar}
              >
                {(
                  [
                    { key: 'ALL', label: 'Tümü' },
                    { key: 'OPEN', label: 'Şu An Açık' },
                    { key: 'DELIVERY', label: 'Teslimat' },
                    { key: 'PICKUP', label: 'Gel-Al' },
                  ] as const
                ).map((item) => {
                  const active = fulfillmentFilter === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      onPress={() => {
                        haptic.light();
                        setFulfillmentFilter(item.key);
                      }}
                      style={[styles.filterPill, active && styles.filterPillActive]}
                    >
                      <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  accessibilityRole="button"
                  disabled={locBusy}
                  onPress={() => void requestNearestSort()}
                  style={[styles.filterPill, userPoint && styles.filterPillActive]}
                >
                  <MaterialCommunityIcons
                    name="crosshairs-gps"
                    size={13}
                    color={userPoint ? colors.onMustard : colors.mustard}
                  />
                  <Text style={[styles.filterPillText, userPoint && styles.filterPillTextActive]}>
                    {locBusy ? 'Konum…' : userPoint ? 'En Yakın Sıralı' : 'Yakınımdakiler'}
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
            {locError ? <Text style={styles.locError}>{locError}</Text> : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabBar}
          >
            {cityOptions.map((opt) => {
              const active = activeCity === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    haptic.light();
                    setActiveCity(opt.key);
                  }}
                  style={styles.tab}
                >
                  <Text style={[styles.tabText, active ? styles.tabTextActive : null]}>
                    {trUpper(`${opt.label} (${opt.count})`)}
                  </Text>
                  <View style={[styles.tabUnderline, active ? styles.tabUnderlineActive : null]} />
                </Pressable>
              );
            })}
          </ScrollView>

          {visible.length === 0 ? (
            <EmptyBlock
              title="Eşleşen şube yok"
              message="Arama veya filtre kriterlerini temizleyip tekrar deneyin."
              actionLabel="Filtreleri Temizle"
              onAction={() => {
                setActiveCity('TÜMÜ');
                setFulfillmentFilter('ALL');
                setSearchQuery('');
              }}
            />
          ) : (
            visible.map(({ branch, openStatus, distanceKm }) => {
              const hours = groupOperatingHours(branch.hours ?? []);
              const eta = formatDeliveryWindow(
                branch.estimatedDeliveryMinutesMin ?? 0,
                branch.estimatedDeliveryMinutesMax ?? 0,
              );
              const city = extractBranchCity(branch.addressLine);
              const hasMap =
                typeof branch.latitude === 'number' && typeof branch.longitude === 'number';
              const fchip = fulfillmentChip(branch);
              const isSelected = preferredBranchId === branch.id;

              return (
                <View
                  key={branch.id}
                  style={[styles.card, isSelected && styles.cardSelected]}
                  accessibilityLabel={`${branch.name}, ${city}`}
                >
                  <View style={styles.cardAside}>
                    <View style={[styles.cardAsideAccent, isSelected && styles.cardAsideSelected]} />
                    <View style={styles.asideTopRow}>
                      <View>
                        <Text style={styles.city}>{trUpper(city || 'ŞUBE')}</Text>
                        {branch.code ? <Text style={styles.code}>{trUpper(branch.code)}</Text> : null}
                      </View>
                      <View style={styles.asideBadges}>
                        {distanceKm !== null ? (
                          <View style={styles.distancePill}>
                            <Text style={styles.distanceText}>
                              {distanceKm.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} km
                            </Text>
                          </View>
                        ) : null}
                        {openStatus.open ? (
                          <View style={styles.statusOpen}>
                            <View style={styles.statusDot} />
                            <Text style={styles.statusOpenText}>{trUpper(openStatus.label)}</Text>
                          </View>
                        ) : (
                          <View style={styles.statusClosed}>
                            <Text style={styles.statusClosedText}>{trUpper(openStatus.label)}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>

                  <View style={styles.cardBody}>
                    <Text style={styles.cardTitle}>{trUpper(branch.name)}</Text>
                    <Text style={styles.cardAddress}>{branch.addressLine}</Text>

                    {branch.phone ? (
                      <Pressable
                        accessibilityRole="link"
                        onPress={() => void Linking.openURL(`tel:${branch.phone}`)}
                        style={styles.phone}
                      >
                        <MaterialCommunityIcons
                          name="phone-outline"
                          size={14}
                          color={colors.mustard}
                        />
                        <Text style={styles.phoneText}>{branch.phone}</Text>
                      </Pressable>
                    ) : null}

                    <View style={styles.metaRow}>
                      <View style={styles.metaChip}>
                        <MaterialCommunityIcons
                          name={fchip.icon}
                          size={14}
                          color={colors.mustard}
                        />
                        <Text style={styles.metaItem}>{fchip.label}</Text>
                      </View>
                      {eta && branch.deliveryEnabled !== false ? (
                        <View style={styles.metaChip}>
                          <MaterialCommunityIcons
                            name="lightning-bolt"
                            size={14}
                            color={colors.mustard}
                          />
                          <Text style={styles.metaItem}>{eta}</Text>
                        </View>
                      ) : null}
                    </View>

                    {hours.length > 0 ? (
                      <View style={styles.hoursBox}>
                        {hours.map((row, i) => (
                          <View key={`${row.label}-${i}`} style={styles.hoursRow}>
                            <Text style={styles.hoursDay}>{trUpper(row.label)}</Text>
                            <Text style={styles.hoursTime}>
                              {row.opensAt} – {row.closesAt}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={styles.hoursFallback}>
                        Hafta içi 11:30 – 23:00 · Pazar 12:00 – 23:00
                      </Text>
                    )}

                    <View style={styles.actions}>
                      {branch.isAcceptingOrders ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void selectBranchForOrder(branch.id)}
                          style={[styles.actionBtn, styles.actionPrimary]}
                        >
                          <MaterialCommunityIcons
                            name={isSelected ? 'check-circle' : 'store-check-outline'}
                            size={16}
                            color={colors.onMustard}
                          />
                          <Text style={styles.actionPrimaryText}>
                            {trUpper(
                              isSelected ? 'Seçili Şube · Menüye Dön' : 'Bu Şubeden Sipariş Ver',
                            )}
                          </Text>
                        </Pressable>
                      ) : null}
                      {hasMap ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            void Linking.openURL(
                              mapsUrl(branch.latitude as number, branch.longitude as number),
                            )
                          }
                          style={styles.actionLink}
                        >
                          <MaterialCommunityIcons
                            name="navigation-variant-outline"
                            size={15}
                            color={colors.onSurface}
                          />
                          <Text style={styles.actionLinkText}>{trUpper('Yol Tarifi')}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })
          )}

          <View style={styles.cta}>
            <Text style={styles.ctaEyebrow}>{trUpper('İletişim')}</Text>
            <Text style={styles.ctaTitle}>{trUpper('Yeni şubeler için iletişime geçin')}</Text>
            <Text style={styles.ctaBody}>
              Türkiye genelinde franchise görüşmeleri ve yeni lokasyon önerileri için ekibimizle
              iletişime geçin.
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => void Linking.openURL('tel:4441399')}
              style={[styles.ctaBtn, styles.ctaBtnPrimary]}
            >
              <MaterialCommunityIcons name="phone" size={16} color={colors.onMustard} />
              <Text style={styles.ctaBtnPrimaryText}>+90 444 1 399</Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

function MetaRow({ label, value }: { label: string; value: number | string }): ReactElement {
  return (
    <View style={styles.metaRowItem}>
      <Text style={styles.metaRowLabel}>{trUpper(label)}</Text>
      <Text style={styles.metaRowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  padded: { padding: space.gutter },
  scroll: { padding: space.gutter, gap: 14, paddingBottom: 40 },

  hero: { gap: 8, paddingTop: space.xs },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrowLine: { width: 28, height: 1, backgroundColor: colors.mustard },
  eyebrow: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
    letterSpacing: 0.6,
  },
  heroTitle: {
    fontFamily: fonts.anton,
    fontSize: 32,
    color: colors.onSurface,
    lineHeight: 36,
    marginTop: 2,
  },
  heroTitleAccent: { color: colors.mustard },
  heroBody: {
    fontFamily: fonts.jakarta,
    fontSize: 13.5,
    color: colors.ash,
    lineHeight: 20,
  },

  metaPanel: {
    backgroundColor: colors.surface,
    borderColor: colors.hairline,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: space.md,
    gap: space.sm,
  },
  metaBig: {
    fontFamily: fonts.anton,
    fontSize: 52,
    color: colors.mustard,
    lineHeight: 54,
  },
  metaRows: { gap: 4 },
  metaRowItem: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  metaRowLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.ash,
    letterSpacing: 0.5,
  },
  metaRowValue: {
    fontFamily: fonts.anton,
    fontSize: 18,
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },

  locatorControls: { gap: 10 },
  searchBox: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairlineBright,
  },
  searchInput: {
    flex: 1,
    color: colors.onSurface,
    fontFamily: fonts.jakarta,
    fontSize: 13.5,
    paddingVertical: 8,
  },
  filterRow: { flexDirection: 'row' },
  pillBar: { gap: 8, paddingVertical: 2 },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  filterPillActive: {
    backgroundColor: colors.mustard,
    borderColor: colors.mustardGlow,
  },
  filterPillText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11.5,
    color: colors.onSurface,
  },
  filterPillTextActive: {
    color: colors.onMustard,
  },
  locError: {
    fontFamily: fonts.jakarta,
    fontSize: 12,
    color: colors.warn,
  },

  tabBar: {
    paddingVertical: 2,
    flexDirection: 'row',
    gap: 4,
  },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  tabText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.ash,
  },
  tabTextActive: { color: colors.mustard },
  tabUnderline: {
    marginTop: 4,
    height: 2,
    width: '60%',
    backgroundColor: 'transparent',
    borderRadius: 1,
  },
  tabUnderlineActive: { backgroundColor: colors.mustard },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
  cardSelected: {
    borderColor: colors.mustard,
  },
  cardAside: {
    padding: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    backgroundColor: colors.surfaceLow,
  },
  cardAsideAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: colors.outlineVariant,
  },
  cardAsideSelected: {
    backgroundColor: colors.mustard,
  },
  asideTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  asideBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  distancePill: {
    backgroundColor: colors.surfaceHigh,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  distanceText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  city: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.mustard,
    letterSpacing: 0.6,
  },
  code: {
    fontFamily: fonts.jakarta,
    fontSize: 10,
    color: colors.ash,
    marginTop: 2,
  },
  statusOpen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.okContainer,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.okBorder,
  },
  statusDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.ok },
  statusOpenText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.ok,
  },
  statusClosed: {
    backgroundColor: colors.dangerContainer,
    borderColor: colors.dangerBorder,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusClosedText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.danger,
  },

  cardBody: {
    padding: space.md,
    gap: space.sm,
  },
  cardTitle: {
    fontFamily: fonts.anton,
    fontSize: 24,
    color: colors.onSurface,
    lineHeight: 28,
  },
  cardAddress: {
    fontFamily: fonts.jakarta,
    fontSize: 13,
    color: colors.ash,
    lineHeight: 20,
  },
  phone: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  phoneText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.mustard,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surfaceLow,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metaItem: {
    fontFamily: fonts.jakartaSemibold,
    fontSize: 11.5,
    color: colors.onSurfaceVariant,
  },
  hoursBox: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surfaceLow,
  },
  hoursRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  hoursDay: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.ash,
  },
  hoursTime: {
    fontFamily: fonts.jakarta,
    fontSize: 11,
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  hoursFallback: {
    fontFamily: fonts.jakarta,
    fontSize: 11,
    color: colors.ash,
    opacity: 0.8,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  actionBtn: {
    flex: 1,
    minHeight: minTouch,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  actionPrimary: { backgroundColor: colors.mustard },
  actionPrimaryText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11.5,
    color: colors.onMustard,
  },
  actionLink: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHigh,
  },
  actionLinkText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11.5,
    color: colors.onSurface,
  },

  cta: {
    backgroundColor: colors.surface,
    borderColor: colors.hairline,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: space.md,
    marginTop: 4,
  },
  ctaEyebrow: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.mustard,
    letterSpacing: 0.8,
  },
  ctaTitle: {
    fontFamily: fonts.anton,
    fontSize: 22,
    color: colors.onSurface,
    marginTop: 2,
    lineHeight: 26,
  },
  ctaBody: {
    fontFamily: fonts.jakarta,
    fontSize: 13,
    color: colors.ash,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 12,
  },
  ctaBtn: {
    minHeight: minTouch,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  ctaBtnPrimary: { backgroundColor: colors.mustard },
  ctaBtnPrimaryText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.onMustard,
  },
});
