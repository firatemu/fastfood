import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { StackHeader } from '../components/stack-header';
import { StickyCta, stickyCtaReserve } from '../components/sticky-cta';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '../components/ui';
import { addressLine } from '../lib/address-map';
import { listCustomerAddresses } from '../lib/addresses';
import { formatApiError } from '../lib/api';
import { getPreferredBranchId } from '../lib/branch-preference';
import { fetchCart } from '../lib/cart';
import { cartLineTitle } from '../lib/cart-present';
import {
  checkDeliveryServiceability,
  fetchCheckoutQuote,
  fetchCheckoutSlots,
  fetchLoyaltyBalance,
  fetchPaymentMethods,
  fetchStorefrontBranches,
  initializeCheckoutPayment,
} from '../lib/checkout';
import {
  buildCheckoutQuotePayload,
  operationalPayMethod,
  paymentInitIdempotencyKey,
  tipMinorFromPreset,
  type FulfillmentMode,
  type ScheduleMode,
  type TipPreset,
} from '../lib/checkout-map';
import { getStoredCouponCode } from '../lib/coupon-store';
import { DEFAULT_DELIVERY_LOCATION, getDeliveryLocation } from '../lib/delivery-location';
import { formatTryMinor } from '../lib/money';
import { snapshotFromQuote, writePaymentSummary } from '../lib/payment-session';
import { quotePresentationRows } from '../lib/quote-present';
import type { Branch, Cart, CheckoutQuote, CustomerAddress, PaymentMethod } from '../lib/schemas';
import { getCustomerSession } from '../lib/session';
import { trUpper } from '../lib/text';
import { colors, fonts, minTouch, radius, space } from '../theme';

const TIP_CHIPS: TipPreset[] = ['none', '15', '25', '50', 'custom'];

function StepCardHeader(props: { step: string; title: string }) {
  return (
    <View style={styles.stepHead}>
      <View style={styles.stepNumBadge}>
        <Text style={styles.stepNumText}>{props.step}</Text>
      </View>
      <Text style={styles.cardTitle}>{trUpper(props.title)}</Text>
    </View>
  );
}

export default function CheckoutRoute() {
  const router = useRouter();
  const [cart, setCart] = useState<Cart | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<FulfillmentMode>('DELIVERY');
  const [location, setLocation] = useState(getDeliveryLocation);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [pickupBranchId, setPickupBranchId] = useState<string | null>(() => getPreferredBranchId());
  const [deliveryBranchId, setDeliveryBranchId] = useState<string | null>(null);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('asap');
  const [slots, setSlots] = useState<Array<{ startAt: string; label: string }>>([]);
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [deliveryNote, setDeliveryNote] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [eco, setEco] = useState(true);
  const [contactless, setContactless] = useState(false);
  const [tipPreset, setTipPreset] = useState<TipPreset>('none');
  const [customTip, setCustomTip] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [payMethod, setPayMethod] = useState('iyzico_hosted');
  const [paying, setPaying] = useState(false);
  const [loyaltyPoints, setLoyaltyPoints] = useState<string | null>(null);
  const [useLoyalty, setUseLoyalty] = useState(false);
  const sessionIdRef = useRef<string | undefined>(undefined);
  const payingRef = useRef(false);
  const authenticated = Boolean(getCustomerSession());
  const tipMinor = tipMinorFromPreset(tipPreset, customTip);
  const couponCode = getStoredCouponCode();

  const reload = useCallback(async () => {
    try {
      const [nextCart, nextBranches, nextMethods] = await Promise.all([
        fetchCart(),
        fetchStorefrontBranches().catch(() => [] as Branch[]),
        fetchPaymentMethods().catch(() => [] as PaymentMethod[]),
      ]);
      setCart(nextCart);
      setBranches(nextBranches);
      const preferredId = getPreferredBranchId();
      setPickupBranchId((prev) => {
        if (prev && nextBranches.some((b) => b.id === prev && b.isAcceptingOrders)) return prev;
        if (preferredId && nextBranches.some((b) => b.id === preferredId && b.isAcceptingOrders)) {
          return preferredId;
        }
        return nextBranches.find((item) => item.isAcceptingOrders)?.id ?? null;
      });
      setMethods(nextMethods);
      setPayMethod(operationalPayMethod(nextMethods));
      let loc = getDeliveryLocation();
      if (authenticated) {
        const [saved, points] = await Promise.all([
          listCustomerAddresses().catch(() => [] as CustomerAddress[]),
          fetchLoyaltyBalance().catch(() => null),
        ]);
        setAddresses(saved);
        setLoyaltyPoints(points);
        const matched = saved.find(
          (item) =>
            Math.abs(item.latitude - loc.latitude) < 1e-4 &&
            Math.abs(item.longitude - loc.longitude) < 1e-4,
        );
        const preferred =
          matched ??
          (loc.label === DEFAULT_DELIVERY_LOCATION.label
            ? (saved.find((item) => item.isDefault) ?? saved[0])
            : undefined);
        if (preferred) {
          setSelectedAddressId(preferred.id);
          setDeliveryNote((prev) => prev || preferred.deliveryNote || '');
          setAccessCode((prev) => prev || preferred.accessCode || '');
          loc = {
            ...loc,
            latitude: preferred.latitude,
            longitude: preferred.longitude,
            label: preferred.label ?? addressLine(preferred) ?? 'Kayıtlı Adres',
          };
        } else {
          setSelectedAddressId(null);
        }
      } else {
        setAddresses([]);
        setSelectedAddressId(null);
        setLoyaltyPoints(null);
        setUseLoyalty(false);
      }
      try {
        const checked = await checkDeliveryServiceability(loc.latitude, loc.longitude, loc.label);
        setLocation(checked);
      } catch {
        setLocation(loc.latitude ? loc : DEFAULT_DELIVERY_LOCATION);
      }
      setStatus('ready');
      setError(null);
    } catch (err) {
      setError(formatApiError(err));
      setStatus('error');
    }
  }, [authenticated]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const quoteKey = useMemo(
    () =>
      JSON.stringify({
        mode,
        pickupBranchId,
        deliveryBranchId,
        lat: location.latitude,
        lng: location.longitude,
        tipMinor,
        eco,
        contactless,
        deliveryNote,
        accessCode,
        scheduledFor: scheduleMode === 'scheduled' ? scheduledFor : null,
        couponCode,
        useLoyalty,
        loyaltyPoints,
        guestName,
        guestPhone,
      }),
    [
      mode,
      pickupBranchId,
      deliveryBranchId,
      location.latitude,
      location.longitude,
      tipMinor,
      eco,
      contactless,
      deliveryNote,
      accessCode,
      scheduleMode,
      scheduledFor,
      couponCode,
      useLoyalty,
      loyaltyPoints,
      guestName,
      guestPhone,
    ],
  );

  useEffect(() => {
    if (status !== 'ready' || !cart?.lineItems.length) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        setQuoteLoading(true);
        try {
          const next = await fetchCheckoutQuote(
            buildCheckoutQuotePayload({
              fulfillmentMode: mode,
              latitude: location.latitude,
              longitude: location.longitude,
              pickupBranchId,
              deliveryBranchId,
              couponCode,
              tipMinor,
              scheduledFor,
              scheduleMode,
              ecoPackaging: eco,
              contactless,
              deliveryNote,
              buildingAccessCode: accessCode,
              guestName: authenticated ? '' : guestName,
              guestPhone: authenticated ? '' : guestPhone,
              checkoutSessionId: sessionIdRef.current,
              addressLabel: location.label,
              loyaltyRequestedMinor: useLoyalty ? loyaltyPoints : null,
            }),
          );
          if (cancelled) return;
          sessionIdRef.current = next.checkoutSessionId;
          setQuote(next);
          setQuoteError(null);
        } catch (err) {
          if (cancelled) return;
          setQuote(null);
          setQuoteError(formatApiError(err));
        } finally {
          if (!cancelled) setQuoteLoading(false);
        }
      })();
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    quoteKey,
    status,
    cart?.lineItems.length,
    accessCode,
    authenticated,
    contactless,
    couponCode,
    deliveryBranchId,
    deliveryNote,
    eco,
    guestName,
    guestPhone,
    location.label,
    location.latitude,
    location.longitude,
    loyaltyPoints,
    mode,
    pickupBranchId,
    scheduleMode,
    scheduledFor,
    tipMinor,
    useLoyalty,
  ]);

  useEffect(() => {
    const branchId = quote?.branchId ?? pickupBranchId;
    if (!branchId) return;
    void fetchCheckoutSlots(branchId)
      .then((data) => setSlots(data.slots))
      .catch(() => setSlots([]));
  }, [quote?.branchId, pickupBranchId]);

  const lines = cart?.lineItems ?? [];
  const currency = quote?.currency ?? lines[0]?.currencySnapshot ?? 'TRY';
  const etaLabel =
    quote?.etaMinutesMin !== undefined
      ? `${quote.etaMinutesMin}–${quote.etaMinutesMax} dk`
      : 'Hazırlık süresi hesaplanıyor';
  const presented = quote ? quotePresentationRows(quote) : null;
  const payDisabled =
    paying ||
    quoteLoading ||
    !quote?.checkoutSessionId ||
    Boolean(presented?.payBlocked) ||
    Boolean(quoteError) ||
    (mode === 'DELIVERY' && !location.serviceable) ||
    (scheduleMode === 'scheduled' && !scheduledFor) ||
    payMethod !== 'iyzico_hosted';

  async function pay() {
    if (payDisabled || !quote?.checkoutSessionId || payingRef.current) return;
    payingRef.current = true;
    setPaying(true);
    setError(null);
    try {
      const fresh = await fetchCheckoutQuote(
        buildCheckoutQuotePayload({
          fulfillmentMode: mode,
          latitude: location.latitude,
          longitude: location.longitude,
          pickupBranchId,
          deliveryBranchId,
          couponCode,
          tipMinor,
          scheduledFor,
          scheduleMode,
          ecoPackaging: eco,
          contactless,
          deliveryNote,
          buildingAccessCode: accessCode,
          guestName: authenticated ? '' : guestName,
          guestPhone: authenticated ? '' : guestPhone,
          checkoutSessionId: quote.checkoutSessionId,
          addressLabel: location.label,
          loyaltyRequestedMinor: useLoyalty ? loyaltyPoints : null,
        }),
      );
      sessionIdRef.current = fresh.checkoutSessionId;
      setQuote(fresh);
      if (!fresh.checkoutSessionId || !fresh.minimumOrderEligible) {
        throw new Error('Ödeme için geçerli bir teklif yok.');
      }
      const init = await initializeCheckoutPayment({
        checkoutSessionId: fresh.checkoutSessionId,
        amountMinor: fresh.finalPayableMinor,
        currency: fresh.currency,
        idempotencyKey: paymentInitIdempotencyKey(fresh.checkoutSessionId),
      });
      writePaymentSummary({
        ...snapshotFromQuote(fresh, lines),
        providerPaymentId: init.providerPaymentId,
        redirectUrl: init.redirectUrl,
      });
      router.replace(`/payment/${fresh.checkoutSessionId}`);
      payingRef.current = false;
      setPaying(false);
    } catch (err) {
      setError(formatApiError(err));
      payingRef.current = false;
      setPaying(false);
    }
  }

  if (status === 'loading' && !cart) {
    return (
      <View style={styles.screen}>
        <StackHeader title="Ödeme" />
        <LoadingBlock label="Checkout yükleniyor…" />
      </View>
    );
  }
  if (status === 'error' && !cart) {
    return (
      <View style={styles.screen}>
        <StackHeader title="Ödeme" />
        <View style={styles.padded}>
          <ErrorBlock
            title="Checkout alınamadı"
            message={error ?? ''}
            onRetry={() => void reload()}
          />
        </View>
      </View>
    );
  }
  if (lines.length === 0) {
    return (
      <View style={styles.screen}>
        <StackHeader title="Ödeme" />
        <View style={styles.padded}>
          <EmptyBlock title="Sepet boş" message="Ödeme için önce menüden ürün ekle." />
        </View>
      </View>
    );
  }

  function onSelectSavedAddress(addr: CustomerAddress) {
    setSelectedAddressId(addr.id);
    setDeliveryNote(addr.deliveryNote ?? '');
    setAccessCode(addr.accessCode ?? '');
    const label = addr.label ?? addressLine(addr) ?? 'Kayıtlı Adres';
    void checkDeliveryServiceability(addr.latitude, addr.longitude, label)
      .then(setLocation)
      .catch(() =>
        setLocation({
          label,
          latitude: addr.latitude,
          longitude: addr.longitude,
          serviceable: location.serviceable,
        }),
      );
  }

  const pickupBranches = branches.filter((item) => item.isAcceptingOrders);
  const methodList =
    methods.length > 0
      ? methods
      : [
          {
            code: 'iyzico_hosted',
            label: 'iyzico 3-D Secure',
            available: true,
            disabledReason: null,
          },
        ];

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StackHeader title="Sipariş & ödeme" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingBottom: stickyCtaReserve + 28 }]}
      >
        <View style={styles.steps}>
          <Text style={styles.stepOn}>{trUpper('1 Sepet')}</Text>
          <Text style={styles.stepOn}>{trUpper('2 Ödeme')}</Text>
          <Text style={styles.stepOff}>{trUpper('3 Onay')}</Text>
        </View>

        {/* 01 Teslimat & Şube */}
        <View style={styles.card}>
          <StepCardHeader step="01" title="Teslimat & Şube" />
          <View style={styles.toggle}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setMode('DELIVERY')}
              style={[styles.toggleBtn, mode === 'DELIVERY' && styles.toggleOn]}
            >
              <MaterialCommunityIcons
                name="moped"
                size={18}
                color={mode === 'DELIVERY' ? colors.onMustard : colors.onSurfaceVariant}
              />
              <Text style={[styles.toggleText, mode === 'DELIVERY' && styles.toggleTextOn]}>
                {trUpper('Adrese teslimat')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setMode('PICKUP')}
              style={[styles.toggleBtn, mode === 'PICKUP' && styles.toggleOn]}
            >
              <MaterialCommunityIcons
                name="storefront-outline"
                size={18}
                color={mode === 'PICKUP' ? colors.onMustard : colors.onSurfaceVariant}
              />
              <View>
                <Text style={[styles.toggleText, mode === 'PICKUP' && styles.toggleTextOn]}>
                  {trUpper('Gel-al')}
                </Text>
                <Text style={[styles.pickupHint, mode === 'PICKUP' && styles.pickupHintOn]}>
                  -%10 Gel-Al Avantajı
                </Text>
              </View>
            </Pressable>
          </View>

          {mode === 'DELIVERY' ? (
            <View style={styles.subSection}>
              <View style={styles.addressHead}>
                <Text style={styles.subLabel}>{trUpper('Teslimat adresi')}</Text>
                <View style={styles.addressActions}>
                  {authenticated ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push('/account/addresses')}
                      style={styles.addressActionBtn}
                    >
                      <Text style={styles.addressActionText}>{trUpper('Adres Defteri')}</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push('/address')}
                    style={styles.addressActionBtn}
                  >
                    <Text style={styles.addressActionText}>
                      {trUpper(authenticated ? 'Haritadan Seç' : 'Konumu Değiştir')}
                    </Text>
                  </Pressable>
                </View>
              </View>
              {authenticated && addresses.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.savedAddressRow}
                >
                  {addresses.map((addr) => {
                    const selected = selectedAddressId === addr.id;
                    return (
                      <Pressable
                        key={addr.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => onSelectSavedAddress(addr)}
                        style={[styles.savedAddressChip, selected && styles.savedAddressChipOn]}
                      >
                        <Text
                          style={[styles.savedAddressTitle, selected && styles.savedAddressTitleOn]}
                          numberOfLines={1}
                        >
                          {addr.label || 'Adres'}
                        </Text>
                        <Text
                          style={[styles.savedAddressSub, selected && styles.savedAddressSubOn]}
                          numberOfLines={1}
                        >
                          {addressLine(addr)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}
              <Text style={styles.strong}>{location.label}</Text>
              <Text style={styles.muted}>
                {location.serviceable
                  ? 'Bu konum 10 km servis alanında.'
                  : 'Bu konum şubelerimize 10 km üzerinde — servis dışı (ödeme kapalı).'}
              </Text>
              {!authenticated ? (
                <View style={styles.gap}>
                  <TextInput
                    value={guestName}
                    onChangeText={setGuestName}
                    placeholder="Ad soyad"
                    placeholderTextColor={colors.ash}
                    style={styles.input}
                    accessibilityLabel="Ad soyad"
                  />
                  <TextInput
                    value={guestPhone}
                    onChangeText={setGuestPhone}
                    placeholder="Telefon"
                    placeholderTextColor={colors.ash}
                    keyboardType="phone-pad"
                    style={styles.input}
                    accessibilityLabel="Telefon"
                  />
                </View>
              ) : null}
              {quote?.serviceableBranches && quote.serviceableBranches.length > 1 ? (
                <View style={styles.branchSelectBox}>
                  <Text style={styles.subLabel}>{trUpper('Teslimat Şubesi Seçimi')}</Text>
                  <Text style={styles.muted}>
                    Adresiniz {quote.serviceableBranches.length} şube kapsamında yer alıyor:
                  </Text>
                  {quote.serviceableBranches.map((b) => {
                    const on = (deliveryBranchId ?? quote.branchId) === b.branchId;
                    return (
                      <Pressable
                        key={b.branchId}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        onPress={() => setDeliveryBranchId(b.branchId)}
                        style={[styles.row, on && styles.rowOn]}
                      >
                        <View style={[styles.radio, on && styles.radioOn]} />
                        <View style={{ flex: 1 }}>
                          <View style={styles.sumRow}>
                            <Text style={styles.strong}>{b.branchName}</Text>
                            {b.distanceKm != null ? (
                              <Text style={styles.mustard}>{b.distanceKm} km</Text>
                            ) : null}
                          </View>
                          {b.branchAddressLine ? (
                            <Text style={styles.muted}>{b.branchAddressLine}</Text>
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : quote?.branchName ? (
                <Text style={styles.muted}>
                  Teslimat Şubesi: <Text style={styles.strong}>{quote.branchName}</Text>
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.subSection}>
              <Text style={styles.subLabel}>{trUpper('Gel-al şubesi')}</Text>
              {pickupBranches.map((branch) => {
                const on = pickupBranchId === branch.id;
                return (
                  <Pressable
                    key={branch.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => setPickupBranchId(branch.id)}
                    style={[styles.row, on && styles.rowOn]}
                  >
                    <View style={[styles.radio, on && styles.radioOn]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.strong}>{branch.name}</Text>
                      <Text style={styles.muted}>{branch.addressLine}</Text>
                    </View>
                  </Pressable>
                );
              })}
              {pickupBranches.length === 0 ? (
                <Text style={styles.muted}>Sipariş kabul eden şube yok.</Text>
              ) : null}
            </View>
          )}
        </View>

        {/* 02 Zamanlama & Notlar */}
        <View style={styles.card}>
          <StepCardHeader
            step="02"
            title={mode === 'PICKUP' ? 'Hazırlama Zamanı & Tercihler' : 'Zamanlama & Notlar'}
          />
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: scheduleMode === 'asap' }}
            onPress={() => setScheduleMode('asap')}
            style={[styles.row, scheduleMode === 'asap' && styles.rowOn]}
          >
            <View style={[styles.radio, scheduleMode === 'asap' && styles.radioOn]} />
            <View>
              <Text style={styles.strong}>Hemen teslimat</Text>
              <Text style={styles.mustard}>{etaLabel}</Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: scheduleMode === 'scheduled' }}
            onPress={() => setScheduleMode('scheduled')}
            style={[styles.row, scheduleMode === 'scheduled' && styles.rowOn]}
          >
            <View style={[styles.radio, scheduleMode === 'scheduled' && styles.radioOn]} />
            <Text style={styles.strong}>İleri bir saate planla</Text>
          </Pressable>
          {scheduleMode === 'scheduled'
            ? slots.map((slot) => (
                <Pressable
                  key={slot.startAt}
                  onPress={() => setScheduledFor(slot.startAt)}
                  style={[styles.slot, scheduledFor === slot.startAt && styles.rowOn]}
                >
                  <Text style={styles.slotText}>{slot.label}</Text>
                </Pressable>
              ))
            : null}
          {scheduleMode === 'scheduled' && slots.length === 0 ? (
            <Text style={styles.muted}>Uygun slot yok — hemen teslimatı dene.</Text>
          ) : null}

          {mode === 'DELIVERY' ? (
            <View style={styles.gap}>
              <TextInput
                value={deliveryNote}
                onChangeText={setDeliveryNote}
                placeholder="Kuryeye teslimat notu"
                placeholderTextColor={colors.ash}
                style={styles.input}
                accessibilityLabel="Teslimat notu"
              />
              <TextInput
                value={accessCode}
                onChangeText={setAccessCode}
                placeholder="Bina / kapı kodu"
                placeholderTextColor={colors.ash}
                style={styles.input}
                accessibilityLabel="Kapı kodu"
              />
            </View>
          ) : null}

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.strong}>Doğa dostu paketleme</Text>
              <Text style={styles.muted}>Plastik çatal ve ıslak mendil istemiyorum.</Text>
            </View>
            <Switch
              value={eco}
              onValueChange={setEco}
              trackColor={{ false: colors.surfaceHighest, true: colors.mustard }}
              thumbColor={colors.white}
            />
          </View>
          {mode === 'DELIVERY' ? (
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.strong}>Temassız teslimat</Text>
                <Text style={styles.muted}>Kapıya bırakılsın.</Text>
              </View>
              <Switch
                value={contactless}
                onValueChange={setContactless}
                trackColor={{ false: colors.surfaceHighest, true: colors.mustard }}
                thumbColor={colors.white}
              />
            </View>
          ) : null}
        </View>

        {/* 03 Ödeme & Bahşiş */}
        <View style={styles.card}>
          <StepCardHeader step="03" title="Ödeme & Bahşiş" />
          <Text style={styles.muted}>
            Kart numarası BURGER HOME’da toplanmaz. Ödeme iyzico 3-D Secure / hosted akışında
            tamamlanır.
          </Text>
          <View style={styles.methodGrid}>
            {methodList.map((method) => {
              const on = payMethod === method.code && method.available;
              return (
                <Pressable
                  key={method.code}
                  disabled={!method.available}
                  onPress={() => {
                    if (method.available) setPayMethod(method.code);
                  }}
                  style={[
                    styles.method,
                    on && styles.methodOn,
                    !method.available && styles.disabled,
                  ]}
                >
                  <Text style={styles.methodLabel}>{method.label}</Text>
                  {!method.available ? (
                    <Text style={styles.methodOff}>{method.disabledReason ?? 'Kapalı'}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {mode === 'DELIVERY' ? (
            <View style={styles.gap}>
              <Text style={styles.subLabel}>{trUpper('Kuryeye bahşiş')}</Text>
              <View style={styles.tipGrid}>
                {TIP_CHIPS.map((preset) => (
                  <Pressable
                    key={preset}
                    onPress={() => setTipPreset(preset)}
                    style={[styles.tip, tipPreset === preset && styles.tipOn]}
                  >
                    <Text style={[styles.tipText, tipPreset === preset && styles.tipTextOn]}>
                      {preset === 'none' ? 'Yok' : preset === 'custom' ? 'Özel' : `+${preset} ₺`}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {tipPreset === 'custom' ? (
                <TextInput
                  value={customTip}
                  onChangeText={setCustomTip}
                  keyboardType="decimal-pad"
                  placeholder="Tutar (₺)"
                  placeholderTextColor={colors.ash}
                  style={styles.input}
                  accessibilityLabel="Özel bahşiş"
                />
              ) : null}
            </View>
          ) : null}

          {authenticated && loyaltyPoints ? (
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.strong}>Club puanı kullan</Text>
                <Text style={styles.muted}>
                  {loyaltyPoints} puan — sunucu uygunluğunu doğrular.
                </Text>
              </View>
              <Switch
                value={useLoyalty}
                onValueChange={setUseLoyalty}
                trackColor={{ false: colors.surfaceHighest, true: colors.mustard }}
                thumbColor={colors.white}
              />
            </View>
          ) : null}
        </View>

        {/* 04 Sipariş Özeti */}
        <View style={styles.card}>
          <StepCardHeader
            step="04"
            title={`Sipariş özeti (${lines.reduce((n, l) => n + l.quantity, 0)} ürün)`}
          />
          {lines.map((line) => (
            <View key={line.id} style={styles.sumRow}>
              <Text style={styles.muted} numberOfLines={1}>
                {line.quantity}× {cartLineTitle(line)}
              </Text>
            </View>
          ))}
          {presented && quote ? (
            <View style={styles.totals}>
              {presented.rows.map((row) => (
                <View key={row.key} style={styles.sumRow}>
                  <Text style={row.kind === 'subtract' ? styles.discount : styles.muted}>
                    {row.key === 'coupon' && couponCode ? `Kupon (${couponCode})` : row.label}
                  </Text>
                  <Text style={row.kind === 'subtract' ? styles.discount : styles.strong}>
                    {row.key === 'delivery' && BigInt(row.amountMinor) === 0n
                      ? 'Ücretsiz / ödeme adımı'
                      : `${row.kind === 'subtract' ? '−' : ''}${formatTryMinor(row.amountMinor, currency)}`}
                  </Text>
                </View>
              ))}
              {presented.payBlocked ? (
                <Text style={styles.err}>Minimum sipariş tutarı karşılanmadı.</Text>
              ) : null}
            </View>
          ) : quoteLoading ? (
            <Text style={styles.muted}>Sunucu teklifi hesaplanıyor…</Text>
          ) : null}
        </View>
        {quoteError ? <Text style={styles.err}>{quoteError}</Text> : null}
        {error ? <Text style={styles.err}>{error}</Text> : null}
      </ScrollView>
      <StickyCta
        label="Siparişi onayla"
        loadingLabel="Hazırlanıyor…"
        priceLabel={quote ? formatTryMinor(quote.finalPayableMinor, currency) : '—'}
        disabled={payDisabled}
        loading={paying}
        hint={
          !location.serviceable && mode === 'DELIVERY'
            ? 'Adres servis dışında.'
            : (quoteError ?? undefined)
        }
        onPress={payDisabled ? undefined : () => void pay()}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  padded: { padding: space.gutter },
  scroll: { padding: space.gutter, gap: space.md },
  steps: { flexDirection: 'row', gap: 12 },
  stepOn: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
  },
  stepOff: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.ash,
  },
  toggle: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceLowest,
    borderRadius: radius.lg,
    padding: 4,
    gap: 4,
  },
  toggleBtn: {
    flex: 1,
    minHeight: minTouch,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  toggleOn: { backgroundColor: colors.mustard },
  toggleText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  toggleTextOn: { color: colors.onMustard },
  pickupHint: { fontFamily: fonts.jakartaBold, fontSize: 9, color: colors.mustard },
  pickupHintOn: { color: colors.onMustard },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.md,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  stepHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepNumBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  stepNumText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  cardTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.onSurface,
    letterSpacing: 0.5,
  },
  subSection: { gap: space.sm },
  subLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurfaceVariant,
    letterSpacing: 0.4,
  },
  branchSelectBox: {
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: space.sm,
  },
  addressHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  addressActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addressActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  addressActionText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
  },
  savedAddressRow: {
    gap: 8,
    paddingVertical: 2,
  },
  savedAddressChip: {
    width: 170,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    gap: 2,
  },
  savedAddressChipOn: {
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.mustard,
  },
  savedAddressTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.onSurface,
  },
  savedAddressTitleOn: {
    color: colors.mustard,
  },
  savedAddressSub: {
    fontFamily: fonts.jakarta,
    fontSize: 11,
    color: colors.ash,
  },
  savedAddressSubOn: {
    color: colors.onSurfaceVariant,
  },
  strong: { fontFamily: fonts.jakartaBold, fontSize: 14, color: colors.onSurface },
  muted: { fontFamily: fonts.jakarta, fontSize: 13, color: colors.ash },
  mustard: { fontFamily: fonts.jakartaBold, fontSize: 12, color: colors.mustard },
  gap: { gap: 8 },
  input: {
    minHeight: minTouch,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLowest,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    color: colors.onSurface,
    paddingHorizontal: space.md,
    fontFamily: fonts.jakarta,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
  },
  rowOn: { backgroundColor: colors.surfaceHigh },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.outline,
  },
  radioOn: { borderColor: colors.mustard, backgroundColor: colors.mustard },
  slot: { padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surfaceLow },
  slotText: { fontFamily: fonts.jakarta, fontSize: 13, color: colors.onSurface },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 },
  methodGrid: { flexDirection: 'row', gap: 8 },
  method: {
    flex: 1,
    minHeight: minTouch + 8,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  methodOn: { backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.goldBorder },
  methodLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurface,
    textAlign: 'center',
  },
  methodOff: { fontFamily: fonts.jakarta, fontSize: 10, color: colors.ash, textAlign: 'center' },
  disabled: { opacity: 0.45 },
  tipGrid: { flexDirection: 'row', gap: 8 },
  tip: {
    flex: 1,
    minHeight: minTouch,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipOn: { backgroundColor: colors.flame },
  tipText: { fontFamily: fonts.jakartaBold, fontSize: 12, color: colors.onSurface },
  tipTextOn: { color: colors.white },
  totals: {
    gap: 6,
    backgroundColor: colors.surfaceLow,
    borderRadius: radius.md,
    padding: space.sm,
  },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  discount: { fontFamily: fonts.jakartaBold, fontSize: 13, color: colors.flame },
  err: { fontFamily: fonts.jakarta, fontSize: 13, color: colors.error },
});
