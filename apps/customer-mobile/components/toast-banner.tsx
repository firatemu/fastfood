import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { haptic } from '../lib/haptics';
import { trUpper } from '../lib/text';
import { colors, fonts, radius, space } from '../theme';

export function ToastBanner(props: {
  message: string | null;
  actionLabel?: string;
  onAction?: () => void;
  bottom?: number;
  tone?: 'ok' | 'error';
}): ReactElement | null {
  if (!props.message) return null;
  const isError = props.tone === 'error';

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: props.bottom ?? 18 }]}>
      <View style={[styles.pill, isError && styles.pillError]}>
        <MaterialCommunityIcons
          name={isError ? 'alert-circle-outline' : 'check-circle'}
          size={18}
          color={isError ? colors.error : colors.mustard}
        />
        <Text style={styles.message} numberOfLines={2}>
          {props.message}
        </Text>
        {props.actionLabel && props.onAction ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptic.light();
              props.onAction?.();
            }}
            style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
          >
            <Text style={styles.actionText}>{trUpper(props.actionLabel)}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: space.gutter,
    right: space.gutter,
    zIndex: 40,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderRadius: radius.xl,
    paddingVertical: 10,
    paddingHorizontal: 14,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  pillError: {
    borderColor: colors.dangerBorder,
  },
  message: {
    flex: 1,
    fontFamily: fonts.jakartaSemibold,
    fontSize: 13,
    color: colors.onSurface,
  },
  action: {
    backgroundColor: colors.mustard,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  actionPressed: {
    backgroundColor: colors.mustardPressed,
  },
  actionText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    letterSpacing: 0.4,
    color: colors.onMustard,
  },
});
