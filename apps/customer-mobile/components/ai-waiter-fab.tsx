import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { haptic } from '../lib/haptics';
import { colors, fonts, radius } from '../theme';

import { useCartSummary } from './use-cart-count';

export function AiWaiterFab(): ReactElement {
  const router = useRouter();
  const { count } = useCartSummary();
  // Sit above the tab bar and above FloatingMiniCart when the cart is non-empty.
  const bottomOffset = count > 0 ? 148 : 88;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="AI Garson ile sesli veya yazılı sipariş ver"
      onPress={() => {
        haptic.medium();
        router.push('/assistant');
      }}
      style={({ pressed }) => [
        styles.fab,
        { bottom: bottomOffset },
        pressed && styles.fabPressed,
      ]}
    >
      <MaterialCommunityIcons name="microphone-outline" size={20} color={colors.onMustard} />
      <Text style={styles.label}>AI Garson</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    zIndex: 35,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.mustard,
    borderColor: colors.mustardGlow,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 11,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
  },
  fabPressed: {
    backgroundColor: colors.mustardPressed,
    transform: [{ scale: 0.96 }],
  },
  label: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.onMustard,
  },
});
