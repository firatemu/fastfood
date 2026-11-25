import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Tabs } from 'expo-router';
import type { ComponentProps, ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '../lib/haptics';
import { colors, fonts, minTouch, radius } from '../theme';

const ITEMS: {
  name: string;
  label: string;
  iconActive: ComponentProps<typeof MaterialCommunityIcons>['name'];
  iconInactive: ComponentProps<typeof MaterialCommunityIcons>['name'];
}[] = [
  {
    name: 'index',
    label: 'Menü',
    iconActive: 'silverware-fork-knife',
    iconInactive: 'silverware-fork-knife',
  },
  {
    name: 'deals',
    label: 'Fırsatlar',
    iconActive: 'ticket-percent',
    iconInactive: 'ticket-percent-outline',
  },
  {
    name: 'orders',
    label: 'Siparişler',
    iconActive: 'receipt-text',
    iconInactive: 'receipt-text-outline',
  },
  {
    name: 'account',
    label: 'Hesabım',
    iconActive: 'account',
    iconInactive: 'account-outline',
  },
];

const FALLBACK_TAB = ITEMS[0];

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export function BurgerTabBar({ state, navigation }: TabBarProps): ReactElement {
  const insets = useSafeAreaInsets();
  if (!FALLBACK_TAB) {
    return <View />;
  }
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
      {state.routes.map((route, index) => {
        const meta = ITEMS.find((item) => item.name === route.name) ?? FALLBACK_TAB;
        const focused = state.index === index;
        const onPress = () => {
          haptic.light();
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            onPress={onPress}
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
          >
            <View style={[styles.topRule, focused && styles.topRuleActive]} />
            <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
              <MaterialCommunityIcons
                name={focused ? meta.iconActive : meta.iconInactive}
                size={21}
                color={focused ? colors.mustard : colors.onSurfaceVariant}
              />
            </View>
            <Text
              numberOfLines={1}
              ellipsizeMode="clip"
              style={[styles.label, focused && styles.labelActive]}
            >
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    minHeight: 68,
    paddingTop: 0,
    backgroundColor: 'rgba(9, 10, 13, 0.98)',
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  item: {
    flex: 1,
    minHeight: minTouch + 12,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 6,
    paddingHorizontal: 2,
    gap: 3,
  },
  itemPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.96 }],
  },
  topRule: {
    width: 28,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'transparent',
    marginBottom: 2,
  },
  topRuleActive: {
    backgroundColor: colors.mustard,
  },
  iconWrap: {
    width: 44,
    height: 28,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.goldSoft,
  },
  label: {
    width: '100%',
    textAlign: 'center',
    fontFamily: fonts.jakartaSemibold,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0,
    includeFontPadding: false,
    paddingHorizontal: 2,
    color: colors.onSurfaceVariant,
  },
  labelActive: {
    color: colors.mustard,
    fontFamily: fonts.jakartaBold,
  },
});
