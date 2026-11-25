import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Link, useRouter } from 'expo-router';
import type { ReactElement } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '../lib/haptics';
import { colors, fonts, hitSlop, radius, space } from '../theme';

import { useUnreadCount } from './use-unread-count';

export function AppHeader(props: {
  locationLabel?: string;
  etaLabel?: string | null;
  kitchenLiveCount?: number;
  isAcceptingOrders?: boolean;
  onLocationPress?: () => void;
  showLocation?: boolean;
}): ReactElement {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const unreadCount = useUnreadCount();

  const inner = (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <View style={styles.topRow}>
        <View style={styles.brandCol}>
          <View style={styles.brandRow}>
            <View style={styles.brandIconWrap}>
              <MaterialCommunityIcons name="fire" size={16} color={colors.onMustard} />
            </View>
            <Text style={styles.brand}>BURGER HOME</Text>
            {props.kitchenLiveCount && props.kitchenLiveCount > 0 ? (
              <View style={styles.liveChip}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>{props.kitchenLiveCount} İZGARA</Text>
              </View>
            ) : null}
          </View>
          {props.showLocation !== false ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Şube seç"
              hitSlop={hitSlop}
              onPress={() => {
                haptic.light();
                if (props.onLocationPress) props.onLocationPress();
                else router.push('/branches');
              }}
              style={({ pressed }) => [styles.locationPill, pressed && styles.locationPressed]}
            >
              <View
                style={[
                  styles.statusDot,
                  props.isAcceptingOrders === false ? styles.statusClosed : styles.statusOpen,
                ]}
              />
              <Text style={styles.locationText} numberOfLines={1}>
                {props.locationLabel ?? 'Şube seç'}
              </Text>
              {props.etaLabel ? (
                <Text style={styles.etaText} numberOfLines={1}>
                  · {props.etaLabel}
                </Text>
              ) : null}
              <MaterialCommunityIcons name="chevron-down" size={14} color={colors.mustard} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.actions}>
          <Link href="/search" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Menüde ara"
              onPress={() => haptic.light()}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
              hitSlop={hitSlop}
            >
              <MaterialCommunityIcons name="magnify" size={19} color={colors.onSurface} />
            </Pressable>
          </Link>
          <Link href="/table" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Masa QR kodu"
              onPress={() => haptic.light()}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
              hitSlop={hitSlop}
            >
              <MaterialCommunityIcons name="qrcode-scan" size={18} color={colors.onSurface} />
            </Pressable>
          </Link>
          <Link href="/account/notifications" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bildirimler"
              onPress={() => haptic.light()}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
              hitSlop={hitSlop}
            >
              <MaterialCommunityIcons name="bell-outline" size={19} color={colors.onSurface} />
              {unreadCount > 0 ? (
                <View style={styles.pip} accessibilityLabel={`${unreadCount} okunmamış bildirim`} />
              ) : null}
            </Pressable>
          </Link>
        </View>
      </View>
    </View>
  );

  if (Platform.OS === 'ios') {
    return (
      <BlurView intensity={45} tint="dark" style={styles.wrap}>
        {inner}
      </BlurView>
    );
  }
  return <View style={[styles.wrap, styles.androidWrap]}>{inner}</View>;
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    zIndex: 20,
    paddingHorizontal: space.gutter,
    paddingBottom: 10,
    backgroundColor: 'rgba(9, 10, 13, 0.96)',
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  androidWrap: {
    backgroundColor: 'rgba(9, 10, 13, 0.98)',
  },
  container: {
    gap: 6,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  brandCol: { flex: 1, minWidth: 0, gap: 6 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  brandIconWrap: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    backgroundColor: colors.mustard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    fontFamily: fonts.anton,
    fontSize: 21,
    letterSpacing: 0.6,
    color: colors.onSurface,
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.emberSoft,
    borderWidth: 1,
    borderColor: colors.flameGlow,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.flame,
  },
  liveText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 9,
    letterSpacing: 0.5,
    color: colors.flame,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  locationPressed: {
    backgroundColor: colors.surfaceHigh,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusOpen: {
    backgroundColor: colors.ok,
  },
  statusClosed: {
    backgroundColor: colors.danger,
  },
  locationText: {
    flexShrink: 1,
    fontFamily: fonts.jakartaSemibold,
    fontSize: 12,
    color: colors.onSurface,
  },
  etaText: {
    flexShrink: 0,
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  actions: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnPressed: {
    backgroundColor: colors.surfaceHigh,
    transform: [{ scale: 0.94 }],
  },
  pip: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.flameDeep,
  },
});
