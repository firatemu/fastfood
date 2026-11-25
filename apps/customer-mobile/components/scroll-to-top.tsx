import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useState, type ReactElement, type RefObject } from 'react';
import {
  Pressable,
  StyleSheet,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from 'react-native';

import { haptic } from '../lib/haptics';
import { colors, radius } from '../theme';

export const SCROLL_TOP_THRESHOLD = 600;

export interface ScrollToTop {
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  visible: boolean;
}

export function useScrollToTop(threshold: number = SCROLL_TOP_THRESHOLD): ScrollToTop {
  const [visible, setVisible] = useState(false);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = event.nativeEvent.contentOffset.y > threshold;
      setVisible((prev) => (prev === next ? prev : next));
    },
    [threshold],
  );

  return { onScroll, visible };
}

export function ScrollToTopFab({
  visible,
  scrollRef,
  bottom,
}: {
  visible: boolean;
  scrollRef: RefObject<ScrollView | null>;
  bottom: number;
}): ReactElement | null {
  if (!visible) return null;

  const scrollToTop = () => {
    haptic.light();
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Sayfanın başına dön"
      onPress={scrollToTop}
      style={({ pressed }) => [styles.fab, { bottom }, pressed && styles.pressed]}
    >
      <MaterialCommunityIcons name="arrow-up" size={20} color={colors.mustard} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 12,
    width: 38,
    height: 38,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16, 18, 24, 0.92)',
    borderWidth: 1,
    borderColor: colors.goldBorder,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.38,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  pressed: { backgroundColor: colors.surfaceHighest, transform: [{ scale: 0.94 }] },
});
