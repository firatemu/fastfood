import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type Insets,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { customizeLabel } from '../lib/customize-label';
import { haptic } from '../lib/haptics';
import { formatTryMinor } from '../lib/money';
import type { VitrineProduct } from '../lib/schemas';
import { cleanDescription, trUpper } from '../lib/text';
import { colors, fonts, hitSlop, radius, space } from '../theme';

import { FavoriteHeart } from './favorite-heart';

const CTA_MIN_HEIGHT = 30;

export function ProductCard(props: { product: VitrineProduct }): ReactElement {
  const image = props.product.imageUrl ?? props.product.heroImageUrl;
  const href: Href = `/products/${props.product.id}`;
  const label = customizeLabel(props.product);
  const badgeText = props.product.badge ?? props.product.accentLabel ?? null;
  const desc = cleanDescription(props.product.description);
  const ratingText =
    props.product.averageRatingBps && props.product.averageRatingBps > 0
      ? (props.product.averageRatingBps / 100).toLocaleString('tr-TR', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })
      : null;

  const metaBits: string[] = [];
  if (props.product.weightGrams != null) metaBits.push(`${props.product.weightGrams}g`);
  else if (props.product.volumeMl != null) metaBits.push(`${props.product.volumeMl}ml`);
  if (props.product.kcal != null) metaBits.push(`${props.product.kcal} kcal`);

  const unavailable = !props.product.isAvailable;

  return (
    <View style={[styles.card, unavailable && styles.cardUnavailable]}>
      <View style={styles.mediaShell}>
        <CardLink href={href} accessibilityLabel={`${props.product.name} ürününü aç`}>
          <View style={styles.pedestal}>
            {image ? (
              <Image
                source={{ uri: image }}
                style={styles.image}
                contentFit="contain"
                accessibilityLabel={props.product.imageAlt ?? props.product.name}
              />
            ) : (
              <View style={[styles.image, styles.imageFallback]} />
            )}

            {badgeText ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText} numberOfLines={1}>
                  {trUpper(badgeText)}
                </Text>
              </View>
            ) : null}

            {ratingText ? (
              <View style={styles.ratingPill}>
                <MaterialCommunityIcons name="star" size={11} color={colors.mustard} />
                <Text style={styles.ratingText}>{ratingText}</Text>
              </View>
            ) : null}

            {unavailable ? (
              <View style={styles.unavailableScrim}>
                <Text style={styles.unavailablePill}>{trUpper('Tükendi')}</Text>
              </View>
            ) : null}
          </View>
        </CardLink>
        <FavoriteHeart productId={props.product.id} name={props.product.name} />
      </View>

      <CardLink href={href} accessibilityLabel={`${props.product.name} detayları`}>
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={2}>
            {props.product.name}
          </Text>
          {metaBits.length > 0 || (props.product.spiceLevel && props.product.spiceLevel > 0) ? (
            <View style={styles.metaRow}>
              {metaBits.length > 0 ? (
                <Text style={styles.metaText} numberOfLines={1}>
                  {metaBits.join(' · ')}
                </Text>
              ) : null}
              {props.product.spiceLevel && props.product.spiceLevel > 0 ? (
                <View style={styles.spiceRow}>
                  <MaterialCommunityIcons name="chili-mild" size={12} color={colors.flame} />
                  {props.product.spiceLevel > 1 ? (
                    <Text style={styles.spiceText}>×{props.product.spiceLevel}</Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : desc ? (
            <Text style={styles.desc} numberOfLines={1}>
              {desc}
            </Text>
          ) : null}
        </View>
      </CardLink>

      <View style={styles.footer}>
        <Text style={styles.price} numberOfLines={1}>
          {formatTryMinor(props.product.basePriceMinor, props.product.currency)}
        </Text>
        <CardLink
          href={href}
          accessibilityLabel={`${props.product.name} — ${unavailable ? 'Tükendi' : label}`}
          hitSlop={hitSlop}
          style={({ pressed }) => [
            styles.customize,
            unavailable && styles.customizeOff,
            pressed && !unavailable && styles.customizePressed,
          ]}
        >
          <View style={styles.customizeContent}>
            {!unavailable ? (
              <MaterialCommunityIcons name="plus" size={13} color={colors.onMustard} />
            ) : null}
            <Text style={[styles.customizeText, unavailable && styles.customizeTextOff]} numberOfLines={1}>
              {unavailable ? 'Tükendi' : label}
            </Text>
          </View>
        </CardLink>
      </View>
    </View>
  );
}

function CardLink(props: {
  href: Href;
  accessibilityLabel: string;
  hitSlop?: Insets;
  style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
  children: ReactNode;
}): ReactElement {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      hitSlop={props.hitSlop}
      onPress={() => {
        haptic.light();
        router.push(props.href);
      }}
      style={props.style}
    >
      {props.children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
  cardUnavailable: {
    opacity: 0.72,
  },
  mediaShell: {
    position: 'relative',
    padding: 6,
    paddingBottom: 2,
  },
  pedestal: {
    height: 126,
    borderRadius: radius.lg,
    backgroundColor: colors.pedestal,
    padding: 6,
    position: 'relative',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imageFallback: {
    backgroundColor: colors.pedestalSoft,
    borderRadius: radius.md,
  },
  badge: {
    position: 'absolute',
    top: 7,
    left: 7,
    maxWidth: '64%',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.flame,
  },
  badgeText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 9,
    letterSpacing: 0.4,
    color: colors.white,
  },
  ratingPill: {
    position: 'absolute',
    bottom: 7,
    left: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: colors.glassDark,
  },
  ratingText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  unavailableScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(9, 10, 13, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unavailablePill: {
    backgroundColor: colors.canvas,
    color: colors.danger,
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    letterSpacing: 0.6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    overflow: 'hidden',
  },
  body: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 4,
    minHeight: 64,
  },
  name: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.onSurface,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    flexShrink: 1,
    fontFamily: fonts.jakartaMedium,
    fontSize: 11,
    color: colors.onSurfaceVariant,
    fontVariant: ['tabular-nums'],
  },
  spiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  spiceText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 10,
    color: colors.flame,
  },
  desc: {
    fontFamily: fonts.jakarta,
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.ash,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
    paddingHorizontal: 10,
    paddingBottom: 10,
    marginTop: 'auto',
  },
  price: {
    flexShrink: 0,
    fontFamily: fonts.jakartaBold,
    fontSize: 14.5,
    color: colors.mustard,
    fontVariant: ['tabular-nums'],
  },
  customize: {
    flexShrink: 1,
    minHeight: CTA_MIN_HEIGHT,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radius.md,
    backgroundColor: colors.mustard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customizeOff: {
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  customizePressed: {
    backgroundColor: colors.mustardPressed,
    transform: [{ scale: 0.95 }],
  },
  customizeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  customizeText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: colors.onMustard,
  },
  customizeTextOff: {
    color: colors.onSurfaceVariant,
  },
});
