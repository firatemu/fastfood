import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { clearDiningContext, readDiningContext, restoreDiningContext } from '../lib/dining-context';
import { haptic } from '../lib/haptics';
import type { DiningTable } from '../lib/schemas';
import { trUpper } from '../lib/text';
import { colors, fonts, hitSlop, radius } from '../theme';

export function DiningContextBanner(): ReactElement | null {
  const router = useRouter();
  const [table, setTable] = useState<DiningTable | null>(() => readDiningContext());

  useFocusEffect(
    useCallback(() => {
      void restoreDiningContext().then((next) => setTable(next));
    }, []),
  );

  if (!table) return null;

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptic.light();
          router.push('/table');
        }}
        style={styles.copyRow}
      >
        <View style={styles.iconBox}>
          <MaterialCommunityIcons name="qrcode" size={16} color={colors.mustard} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.kicker}>{trUpper('Aktif Masa Bağlamı')}</Text>
          <Text style={styles.label} numberOfLines={1}>
            {table.label}
            {table.branchName ? ` · ${table.branchName}` : ''}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Masa bağlamını kaldır"
        hitSlop={hitSlop}
        onPress={() => {
          haptic.light();
          void clearDiningContext().then(() => setTable(null));
        }}
        style={styles.closeBtn}
      >
        <MaterialCommunityIcons name="close" size={16} color={colors.onSurfaceVariant} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  copyRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, minWidth: 0 },
  kicker: {
    fontFamily: fonts.jakartaBold,
    fontSize: 9,
    letterSpacing: 0.7,
    color: colors.mustard,
  },
  label: {
    fontFamily: fonts.jakartaSemibold,
    fontSize: 12,
    color: colors.onSurface,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
