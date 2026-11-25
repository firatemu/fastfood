import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, ScrollView } from 'react-native';

import { FloatingMiniCart } from '../components/floating-mini-cart';
import { ProductCard } from '../components/product-card';
import { ScrollToTopFab, useScrollToTop } from '../components/scroll-to-top';
import { StackHeader } from '../components/stack-header';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '../components/ui';
import { useCartCount } from '../components/use-cart-count';
import { formatApiError } from '../lib/api';
import { usePreferredBranchId } from '../lib/branch-preference';
import { haptic } from '../lib/haptics';
import { fetchStorefrontHome } from '../lib/home';
import type { StorefrontHome } from '../lib/schemas';
import { trUpper } from '../lib/text';
import { colors, fonts, hitSlop, minTouch, radius, space } from '../theme';

const POPULAR_TAGS = [
  { label: 'Classic Burger', query: 'Classic' },
  { label: 'Cheese Burger', query: 'Cheese' },
  { label: 'Spicy Hotdog', query: 'Hotdog' },
  { label: 'Crispy Chicken', query: 'Chicken' },
  { label: 'Patates', query: 'Patates' },
];

export default function SearchRoute() {
  const scrollRef = useRef<ScrollView>(null);
  const top = useScrollToTop();
  const preferredBranchId = usePreferredBranchId();
  const cartCount = useCartCount();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [home, setHome] = useState<StorefrontHome | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    const handle = setTimeout(() => setDebounced(query.trim().slice(0, 80)), 280);
    return () => clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await fetchStorefrontHome({
          q: debounced || undefined,
          branchId: preferredBranchId ?? undefined,
        });
        if (!alive) return;
        setHome(data);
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
  }, [debounced, nonce, preferredBranchId]);

  const products = home?.products ?? [];

  return (
    <View style={styles.screen}>
      <StackHeader title="Lezzet Ara" />
      <View style={styles.searchHeader}>
        <View style={[styles.field, isFocused && styles.fieldFocused]}>
          <MaterialCommunityIcons
            name="magnify"
            size={20}
            color={isFocused ? colors.mustard : colors.onSurfaceVariant}
          />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder="Burger, sos veya lezzet ara..."
            placeholderTextColor={colors.ash}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            maxLength={80}
            style={styles.input}
            accessibilityLabel="Menü araması"
          />
          {query.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Aramayı temizle"
              onPress={() => {
                haptic.light();
                setQuery('');
              }}
              hitSlop={hitSlop}
            >
              <MaterialCommunityIcons name="close-circle" size={18} color={colors.onSurfaceVariant} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.popularWrap}>
          <Text style={styles.popularLabel}>{trUpper('Popüler')}:</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.popularList}
          >
            {POPULAR_TAGS.map((tag) => (
              <Pressable
                key={tag.query}
                accessibilityRole="button"
                onPress={() => {
                  haptic.light();
                  setQuery(tag.query);
                }}
                style={({ pressed }) => [
                  styles.tagPill,
                  query === tag.query && styles.tagPillActive,
                  pressed && styles.tagPillPressed,
                ]}
              >
                <Text style={[styles.tagText, query === tag.query && styles.tagTextActive]}>
                  {tag.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          {debounced ? (
            <View style={styles.resultBadge}>
              <Text style={styles.resultBadgeText}>{products.length}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {status === 'loading' && !home ? (
        <View style={styles.padded}>
          <LoadingBlock label="Katalog aranıyor…" />
        </View>
      ) : status === 'error' && !home ? (
        <View style={styles.padded}>
          <ErrorBlock
            title="Arama Hatası"
            message={error ?? 'Katalog yanıt vermedi.'}
            onRetry={() => {
              setStatus('loading');
              setNonce((n) => n + 1);
            }}
          />
        </View>
      ) : products.length === 0 ? (
        <View style={styles.padded}>
          <EmptyBlock
            title={debounced ? 'Sonuç Bulunamadı' : 'Menü Boş'}
            message={
              debounced
                ? `“${debounced}” ile eşleşen bir burger veya lezzet bulamadık.`
                : 'Şu an listelenecek ürün yok.'
            }
            icon="magnify-remove-outline"
            actionLabel={debounced ? 'Aramayı Temizle' : undefined}
            onAction={debounced ? () => setQuery('') : undefined}
          />
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          onScroll={top.onScroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.grid,
            { paddingBottom: cartCount > 0 ? 112 : space.xl },
          ]}
        >
          {products.map((product) => (
            <View key={product.id} style={styles.cell}>
              <ProductCard product={product} />
            </View>
          ))}
        </ScrollView>
      )}
      <FloatingMiniCart bottom={16} />
      <ScrollToTopFab visible={top.visible} scrollRef={scrollRef} bottom={cartCount > 0 ? 84 : 24} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  searchHeader: {
    paddingHorizontal: space.gutter,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: space.sm,
    backgroundColor: colors.canvas,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  field: {
    minHeight: minTouch + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairlineBright,
  },
  fieldFocused: {
    borderColor: colors.mustard,
    backgroundColor: colors.surfaceHigh,
  },
  input: {
    flex: 1,
    color: colors.onSurface,
    fontFamily: fonts.jakarta,
    fontSize: 14,
    paddingVertical: 10,
  },
  popularWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  popularLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  popularList: {
    gap: 6,
    paddingVertical: 2,
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  tagPillActive: {
    backgroundColor: colors.mustard,
    borderColor: colors.mustardGlow,
  },
  tagPillPressed: {
    transform: [{ scale: 0.95 }],
  },
  tagText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurface,
  },
  tagTextActive: {
    color: colors.onMustard,
  },
  resultBadge: {
    backgroundColor: colors.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  resultBadgeText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  padded: { padding: space.gutter, marginTop: space.md },
  grid: {
    paddingHorizontal: space.gutter,
    paddingTop: space.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  cell: { width: '47%', flexGrow: 1, maxWidth: '48.5%' },
});
