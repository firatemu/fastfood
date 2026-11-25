import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { authRouteParams } from '../lib/auth-nav';
import { haptic } from '../lib/haptics';
import { formatTryMinor } from '../lib/money';
import { trUpper } from '../lib/text';
import { useCustomerSession } from '../lib/use-session';
import { colors, fonts, radius, space } from '../theme';

import { useCartSummary } from './use-cart-count';

export const MINI_CART_HEIGHT = 54;

export function FloatingMiniCart(props: { bottom?: number }): ReactElement | null {
  const router = useRouter();
  const session = useCustomerSession();
  const { count, subtotalMinor, currency } = useCartSummary();

  if (count <= 0) return null;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: props.bottom ?? 12 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Sepeti gör, ${count} ürün`}
        onPress={() => {
          haptic.medium();
          if (session) {
            router.push('/cart');
          } else {
            router.push({ pathname: '/auth', params: authRouteParams('/cart') });
          }
        }}
        style={({ pressed }) => [styles.bar, pressed && styles.barPressed]}
      >
        <View style={styles.left}>
          <View style={styles.countBadge}>
            <Text style={styles.countText}>{count > 99 ? '99+' : String(count)}</Text>
          </View>
          <View style={styles.copy}>
            <Text style={styles.title}>{trUpper('Sepeti Gör')}</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {session ? 'Teslimat veya Gel-Al için hazır' : 'Ödeme için giriş yap'}
            </Text>
          </View>
        </View>
        <View style={styles.right}>
          <Text style={styles.total}>{formatTryMinor(subtotalMinor, currency)}</Text>
          <MaterialCommunityIcons name="arrow-right" size={18} color={colors.onMustard} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: space.gutter,
    right: space.gutter,
    zIndex: 30,
  },
  bar: {
    minHeight: MINI_CART_HEIGHT,
    borderRadius: radius.xl,
    backgroundColor: colors.mustard,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    borderWidth: 1,
    borderColor: colors.mustardGlow,
  },
  barPressed: {
    backgroundColor: colors.mustardPressed,
    transform: [{ scale: 0.985 }],
  },
  left: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  countBadge: {
    minWidth: 30,
    height: 30,
    borderRadius: radius.md,
    backgroundColor: colors.onMustard,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  copy: { flex: 1, minWidth: 0 },
  title: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    letterSpacing: 0.5,
    color: colors.onMustard,
  },
  subtitle: {
    fontFamily: fonts.jakartaMedium,
    fontSize: 11,
    color: 'rgba(36, 23, 0, 0.78)',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  total: {
    fontFamily: fonts.anton,
    fontSize: 19,
    color: colors.onMustard,
    fontVariant: ['tabular-nums'],
  },
});
