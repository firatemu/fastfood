/**
 * BURGER HOME Mobile "Nocturnal Smash Atelier" tokens.
 *
 * Independent of @fastfood/design-tokens (ADR-008): web and mobile share the
 * design *decisions*, never the code. Dark-first palette engineered so vibrant
 * burger photography on `#F7F5F0` gallery pedestals pops cleanly against obsidian
 * charcoal surfaces.
 */

export const colors = {
  canvas: '#090A0D',
  surfaceLowest: '#050608',
  surfaceLow: '#101218',
  surface: '#151821',
  surfaceHigh: '#1E222E',
  surfaceHighest: '#282D3C',
  surfaceVariant: '#1E222E',

  /** Pure white studio pedestal so white-ground food photography blends seamlessly with dark cards. */
  pedestal: '#FFFFFF',
  pedestalSoft: '#F3F4F6',
  glassDark: 'rgba(9, 10, 13, 0.84)',
  goldBorder: 'rgba(254, 179, 0, 0.35)',
  goldSoft: 'rgba(254, 179, 0, 0.14)',
  emberSoft: 'rgba(255, 87, 34, 0.16)',

  onSurface: '#F3F4F6',
  onBackground: '#F3F4F6',
  onSurfaceVariant: '#9CA3AF',

  outline: '#3A4052',
  outlineVariant: '#252936',

  /** Primary action accent: warm smash gold. */
  mustard: '#FEB300',
  mustardGlow: '#FFBA38',
  mustardPressed: '#C08600',
  onMustard: '#241700',

  /** Brand fire: flame highlights and limited/ember badges. */
  flame: '#FF5722',
  ember: '#E64A19',
  flameDeep: '#FC5A29',
  flameGlow: 'rgba(255, 87, 34, 0.25)',
  onFlame: '#3A0D00',

  /** Status vocabulary. Its own hues, never the accent. */
  ok: '#5DDC9A',
  okContainer: 'rgba(93, 220, 154, 0.12)',
  okBorder: 'rgba(93, 220, 154, 0.34)',
  warn: '#F0C674',
  warnContainer: 'rgba(240, 198, 116, 0.12)',
  warnBorder: 'rgba(240, 198, 116, 0.34)',
  danger: '#FF8F85',
  dangerContainer: 'rgba(255, 143, 133, 0.12)',
  dangerBorder: 'rgba(255, 143, 133, 0.34)',
  info: '#8AB4F8',
  infoContainer: 'rgba(138, 180, 248, 0.12)',
  infoBorder: 'rgba(138, 180, 248, 0.34)',
  onDangerContainer: '#FFDAD6',

  ash: '#9CA3AF',
  error: '#FF8F85',

  mustardBloom: 'rgba(254, 179, 0, 0.16)',
  mustardGlowSoft: 'rgba(254, 179, 0, 0.15)',
  surfaceGlass: 'rgba(21, 24, 33, 0.90)',
  errorContainer: 'rgba(255, 143, 133, 0.12)',
  onErrorContainer: '#FFDAD6',
  white: '#FFFFFF',
  hairline: 'rgba(255, 255, 255, 0.08)',
  hairlineBright: 'rgba(255, 255, 255, 0.16)',
  scrim: 'rgba(0, 0, 0, 0.72)',
  shadowOverlay: '#000000',
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 40,
  gutter: 16,
  margin: 20,
  row: 12,
} as const;

export const radius = {
  xs: 3,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 24,
  full: 9999,
} as const;

export const fonts = {
  anton: 'Anton_400Regular',
  jakarta: 'PlusJakartaSans_400Regular',
  jakartaMedium: 'PlusJakartaSans_500Medium',
  jakartaSemibold: 'PlusJakartaSans_600SemiBold',
  jakartaBold: 'PlusJakartaSans_700Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.anton, fontSize: 44, lineHeight: 40, letterSpacing: -0.4 },

  headlineXl: { fontFamily: fonts.jakartaBold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2 },
  headlineLg: { fontFamily: fonts.jakartaBold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2 },
  headlineMd: { fontFamily: fonts.jakartaBold, fontSize: 17, lineHeight: 24, letterSpacing: -0.1 },
  headlineSm: {
    fontFamily: fonts.jakartaSemibold,
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: -0.1,
  },

  bodyLg: { fontFamily: fonts.jakarta, fontSize: 15, lineHeight: 24 },
  bodyMd: { fontFamily: fonts.jakarta, fontSize: 14, lineHeight: 21 },
  bodySm: { fontFamily: fonts.jakarta, fontSize: 13, lineHeight: 19 },
  labelLg: { fontFamily: fonts.jakartaSemibold, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  labelMd: { fontFamily: fonts.jakartaSemibold, fontSize: 12, lineHeight: 16, letterSpacing: 0 },
  labelSm: { fontFamily: fonts.jakartaBold, fontSize: 11, lineHeight: 15, letterSpacing: 0.8 },
  button: { fontFamily: fonts.jakartaSemibold, fontSize: 13, lineHeight: 16, letterSpacing: 0 },
} as const;

export const hitSlop = { top: 8, bottom: 8, left: 8, right: 8 } as const;
export const minTouch = 44;
