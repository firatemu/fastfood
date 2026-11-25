import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { haptic } from '../lib/haptics';
import { formatTryMinor } from '../lib/money';
import type { StorefrontHome } from '../lib/schemas';
import { cleanDescription, formatCountdownHms, trUpper } from '../lib/text';
import { colors, fonts, minTouch, radius, space } from '../theme';

export function ComboCard(props: {
  combo: NonNullable<StorefrontHome['combo']>;
  busy?: boolean;
  onAdd?: () => void;
}): ReactElement {
  const [now, setNow] = useState(() => Date.now());
  const hasEndsAt = Boolean(props.combo.endsAt && !props.combo.expired);

  useEffect(() => {
    if (!hasEndsAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasEndsAt]);

  if (props.combo.expired) {
    return (
      <View style={styles.card}>
        <Text style={styles.expired}>Günün kombo fırsatı şu an yayında değil.</Text>
      </View>
    );
  }

  const countdown = formatCountdownHms(props.combo.endsAt, now);
  const desc = cleanDescription(props.combo.description);

  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <View style={styles.pills}>
          {props.combo.savingsPercent !== null ? (
            <View style={styles.savings}>
              <MaterialCommunityIcons name="tag-outline" size={12} color={colors.white} />
              <Text style={styles.savingsText}>%{props.combo.savingsPercent} TASARRUF</Text>
            </View>
          ) : null}
          <Text style={styles.kicker}>{trUpper('Günün Pitmaster Kombosu')}</Text>
        </View>
        {countdown ? (
          <View style={styles.timerPill}>
            <MaterialCommunityIcons name="timer-outline" size={12} color={colors.mustard} />
            <Text style={styles.timerText}>{countdown}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={styles.name}>{props.combo.name}</Text>
          {desc ? (
            <Text style={styles.desc} numberOfLines={2}>
              {desc}
            </Text>
          ) : null}
          {props.combo.items.length > 0 ? (
            <View style={styles.itemsRow}>
              {props.combo.items.slice(0, 3).map((item) => (
                <Text key={item.productId} style={styles.itemChip} numberOfLines={1}>
                  {item.quantity}× {item.name}
                </Text>
              ))}
            </View>
          ) : null}
          <View style={styles.priceRow}>
            <Text style={styles.price}>
              {formatTryMinor(props.combo.bundlePriceMinor, props.combo.currency)}
            </Text>
            {props.combo.compareAtMinor ? (
              <Text style={styles.compare}>
                {formatTryMinor(props.combo.compareAtMinor, props.combo.currency)}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.pedestal}>
          {props.combo.imageUrl ? (
            <Image
              source={{ uri: props.combo.imageUrl }}
              style={styles.image}
              contentFit="contain"
              accessibilityLabel={props.combo.name}
            />
          ) : (
            <View style={[styles.image, styles.imageFallback]} />
          )}
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={props.busy}
        onPress={() => {
          haptic.medium();
          props.onAdd?.();
        }}
        style={({ pressed }) => [styles.cta, (pressed || props.busy) && styles.ctaPressed]}
      >
        <MaterialCommunityIcons name="lightning-bolt" size={16} color={colors.onMustard} />
        <Text style={styles.ctaLabel}>
          {trUpper(props.busy ? 'Ekleniyor…' : 'Tek Tıkla Komboyu Sepete Ekle')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.md,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.hairlineBright,
    overflow: 'hidden',
  },
  expired: {
    fontFamily: fonts.jakarta,
    fontSize: 14,
    color: colors.ash,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 },
  savings: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.flameDeep,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  savingsText: {
    color: colors.white,
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 0.2,
  },
  kicker: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: colors.mustard,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  timerText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  copy: { flex: 1, gap: 5 },
  name: {
    fontFamily: fonts.jakartaBold,
    fontSize: 16,
    color: colors.onSurface,
  },
  desc: {
    fontFamily: fonts.jakarta,
    fontSize: 12,
    lineHeight: 17,
    color: colors.onSurfaceVariant,
  },
  itemsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  itemChip: {
    fontFamily: fonts.jakartaSemibold,
    fontSize: 10,
    color: colors.onSurface,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 },
  price: {
    fontFamily: fonts.anton,
    fontSize: 22,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  compare: {
    fontFamily: fonts.jakarta,
    fontSize: 13,
    color: colors.onSurfaceVariant,
    textDecorationLine: 'line-through',
    fontVariant: ['tabular-nums'],
  },
  pedestal: {
    width: 96,
    height: 96,
    borderRadius: radius.lg,
    backgroundColor: colors.pedestal,
    padding: 6,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imageFallback: { backgroundColor: colors.pedestalSoft, borderRadius: radius.md },
  cta: {
    minHeight: minTouch,
    borderRadius: radius.md,
    backgroundColor: colors.mustard,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: space.md,
  },
  ctaPressed: {
    backgroundColor: colors.mustardPressed,
    transform: [{ scale: 0.98 }],
  },
  ctaLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    letterSpacing: 0.5,
    color: colors.onMustard,
  },
});
