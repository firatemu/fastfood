import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { haptic } from '../lib/haptics';
import { formatTryMinor } from '../lib/money';
import type { VitrineProduct } from '../lib/schemas';
import { cleanDescription, trUpper } from '../lib/text';
import { colors, fonts, hitSlop, minTouch, radius, space } from '../theme';

export function HomeHeroCard(props: {
  product: VitrineProduct;
  busy?: boolean;
  onAdd?: () => void;
}): ReactElement {
  const image = props.product.heroImageUrl ?? props.product.imageUrl;
  const specs = props.product.heroSpecs.slice(0, 3);
  const desc = cleanDescription(props.product.heroDescription ?? props.product.description);
  const ratingText =
    props.product.averageRatingBps && props.product.averageRatingBps > 0
      ? (props.product.averageRatingBps / 100).toLocaleString('tr-TR', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })
      : null;

  return (
    <View style={styles.card}>
      <View style={styles.stageWrap}>
        {image ? (
          <Image
            source={{ uri: image }}
            style={styles.image}
            contentFit="contain"
            accessibilityLabel={props.product.imageAlt ?? props.product.name}
          />
        ) : (
          <View style={[styles.image, styles.fallback]} />
        )}

        {(ratingText || props.product.soldCount > 0) ? (
          <View style={styles.socialPill}>
            {ratingText ? (
              <>
                <MaterialCommunityIcons name="star" size={13} color={colors.mustard} />
                <Text style={styles.socialText}>{ratingText}</Text>
              </>
            ) : (
              <MaterialCommunityIcons name="fire" size={13} color={colors.flame} />
            )}
            {props.product.soldCount > 0 ? (
              <Text style={styles.socialMeta}>
                {ratingText ? ' · ' : ''}
                {props.product.soldCount}+ sipariş
              </Text>
            ) : null}
          </View>
        ) : null}

        {props.product.badge ? (
          <View style={styles.badgePill}>
            <Text style={styles.badgeText}>{trUpper(props.product.badge)}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <View style={styles.titleCol}>
            <Text style={styles.eyebrow}>
              {trUpper(props.product.eyebrow ?? 'Ayın Smash Yıldızı')}
            </Text>
            <Text style={styles.name} numberOfLines={2}>
              {trUpper(props.product.name)}
            </Text>
          </View>
          <Text style={styles.price}>
            {formatTryMinor(props.product.basePriceMinor, props.product.currency)}
          </Text>
        </View>

        {desc ? (
          <Text style={styles.desc} numberOfLines={2}>
            {desc}
          </Text>
        ) : null}

        {specs.length > 0 ? (
          <View style={styles.specsRow}>
            {specs.map((spec) => (
              <View key={spec.key} style={styles.specChip}>
                <Text style={styles.specChipLabel}>{spec.label}</Text>
                <Text style={styles.specChipValue}>{spec.value}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.ctaRow}>
          <Pressable
            accessibilityRole="button"
            disabled={!props.product.isAvailable || props.busy}
            onPress={() => {
              haptic.medium();
              props.onAdd?.();
            }}
            style={({ pressed }) => [
              styles.ctaWrap,
              (pressed || props.busy) && styles.ctaPressed,
              !props.product.isAvailable && styles.disabled,
            ]}
          >
            <LinearGradient
              colors={[colors.mustard, colors.mustardGlow]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.cta}
            >
              <MaterialCommunityIcons name="cart-plus" size={17} color={colors.onMustard} />
              <Text style={styles.ctaLabel}>
                {trUpper(
                  !props.product.isAvailable
                    ? 'Şu An Tükendi'
                    : props.busy
                      ? 'Ekleniyor…'
                      : 'Hemen Sepete Ekle',
                )}
              </Text>
            </LinearGradient>
          </Pressable>
          <Link href={`/products/${props.product.id}`} asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Burger detay ve özelleştir"
              onPress={() => haptic.light()}
              hitSlop={hitSlop}
              style={({ pressed }) => [styles.tune, pressed && styles.tunePressed]}
            >
              <MaterialCommunityIcons name="tune-variant" size={20} color={colors.onSurface} />
            </Pressable>
          </Link>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xxl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairlineBright,
  },
  stageWrap: {
    margin: 10,
    height: 204,
    borderRadius: radius.xl,
    backgroundColor: colors.pedestal,
    padding: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  image: { width: '100%', height: '100%' },
  fallback: { backgroundColor: colors.pedestalSoft },
  socialPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.glassDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  socialText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  socialMeta: {
    fontFamily: fonts.jakartaSemibold,
    fontSize: 11,
    color: colors.onSurfaceVariant,
    fontVariant: ['tabular-nums'],
  },
  badgePill: {
    position: 'absolute',
    top: 10,
    right: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.flameDeep,
  },
  badgeText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 0.4,
    color: colors.white,
  },
  body: {
    paddingHorizontal: space.md,
    paddingBottom: space.md,
    paddingTop: 2,
    gap: 8,
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm },
  titleCol: { flex: 1, minWidth: 0 },
  eyebrow: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 1.1,
    color: colors.mustard,
  },
  name: {
    fontFamily: fonts.anton,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: 0.3,
    color: colors.onSurface,
    marginTop: 2,
  },
  price: {
    fontFamily: fonts.anton,
    fontSize: 27,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  desc: {
    fontFamily: fonts.jakarta,
    fontSize: 13,
    lineHeight: 19,
    color: colors.onSurfaceVariant,
  },
  specsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  specChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.full,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  specChipLabel: {
    fontFamily: fonts.jakartaSemibold,
    fontSize: 10,
    color: colors.onSurfaceVariant,
  },
  specChipValue: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.onSurface,
  },
  ctaRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: 2 },
  ctaWrap: { flex: 1, borderRadius: radius.md, overflow: 'hidden' },
  ctaPressed: { opacity: 0.86, transform: [{ scale: 0.985 }] },
  disabled: { opacity: 0.42 },
  cta: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: space.md,
  },
  ctaLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: colors.onMustard,
  },
  tune: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tunePressed: {
    backgroundColor: colors.surfaceHighest,
    transform: [{ scale: 0.94 }],
  },
});
