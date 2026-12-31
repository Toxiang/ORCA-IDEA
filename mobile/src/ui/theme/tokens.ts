import { tokens as idea } from '../../../../src/shared/theme/builtin-idea-theme.json'
import { Platform, StyleSheet } from 'react-native'

// Orca Mobile foundations, copied from the Paper file "Orca Mobile" (Foundations page).
// Values are Paper's as drawn; the board each group comes from is named above it.

// Color: semantic tokens on Radix Colors 3.0 slate, iris, green, amber, red and blue.
export const lightColors = {
  background: '#FFFFFF',
  backgroundGrouped: '#F0F0F3',
  card: '#FFFFFF',
  popover: '#FFFFFF',
  foreground: '#1C2024',
  mutedForeground: '#60646C',
  faintForeground: '#8B8D98',
  fill: '#0000330F',
  fillHover: '#00002D17',
  fillPressed: '#0009321F',
  separator: '#D9D9E0',
  input: '#CDCED6',
  borderStrong: '#B9BBC6',
  primary: '#1C2024',
  primaryForeground: '#FCFCFD',
  brand: '#5B5BD6',
  brandPressed: '#5151CD',
  brandSubtle: '#F0F1FE',
  brandSubtlePressed: '#DADCFF',
  brandBorder: '#B8BAF8',
  brandRing: '#9B9EF0',
  brandText: '#5753C6',
  brandForeground: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.6)',
  success: '#30A46C',
  successSubtle: '#E6F6EB',
  successText: '#218358',
  warning: '#FFC53D',
  warningSubtle: '#FFF7C2',
  warningText: '#AB6400',
  warningForeground: '#4F3422',
  danger: '#E5484D',
  dangerSubtle: '#FEEBEC',
  dangerText: '#CE2C31',
  info: '#0090FF',
  infoSubtle: '#E6F4FE',
  infoText: '#0D74CE'
} as const

export type UiColorName = keyof typeof lightColors
export type UiColors = Readonly<Record<UiColorName, string>>

export const darkColors: UiColors = {
  background: idea['--background'],
  backgroundGrouped: idea['--background'],
  card: idea['--card'],
  popover: idea['--popover'],
  foreground: idea['--accent-foreground'],
  mutedForeground: idea['--foreground'],
  faintForeground: idea['--muted-foreground'],
  fill: idea['--secondary'],
  fillHover: idea['--accent'],
  fillPressed: idea['--tab-active'],
  separator: idea['--menu-separator'],
  input: idea['--input'],
  borderStrong: idea['--split-divider-hover'],
  primary: idea['--primary'],
  primaryForeground: idea['--primary-foreground'],
  brand: idea['--primary'],
  brandPressed: idea['--tab-active'],
  brandSubtle: idea['--secondary'],
  brandSubtlePressed: idea['--accent'],
  brandBorder: idea['--split-divider-hover'],
  brandRing: idea['--ring'],
  brandText: idea['--text-link'],
  brandForeground: idea['--primary-foreground'],
  overlay: 'rgba(0, 0, 0, 0.9)',
  success: '#30A46C',
  successSubtle: idea['--diff-added-background'],
  successText: idea['--diff-added'],
  warning: '#FFC53D',
  warningSubtle: '#302008',
  warningText: '#FFCA16',
  warningForeground: '#4F3422',
  danger: '#E5484D',
  dangerSubtle: idea['--diff-removed-background'],
  dangerText: idea['--diff-removed'],
  info: idea['--ring'],
  infoSubtle: idea['--secondary'],
  infoText: idea['--chart-5']
}

// Space: 4 pt grid. Inside a group 4–12, between groups 24–32. 10, 11 and 13 exist for control heights.
export const space = {
  0.5: 2,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  11: 44,
  12: 48,
  13: 52,
  16: 64
} as const

// Screen margin and row inset: 16, or 20 on phones 414 pt and wider.
const WIDE_PHONE_MIN_WIDTH = 414

export function screenMargin(windowWidth: number): number {
  return windowWidth >= WIDE_PHONE_MIN_WIDTH ? space[5] : space[4]
}

// Radius: inner radius = outer radius − padding, so nested corners share one centre.
export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 28,
  full: 9999
} as const

// Borders: hairline separators (StyleSheet.hairlineWidth), 1 pt input and floating rings, 2 pt brand focus.
export const borderWidth = {
  // react-native-web's hairlineWidth is 1 px; Paper's hairline is 0.5.
  hairline: Platform.OS === 'web' ? 0.5 : StyleSheet.hairlineWidth,
  input: 1,
  focus: 2
} as const

// Touch: 44 pt hit areas (HIG; Android's 48 dp comes from hitSlop), control heights from Apple's scale.
export const hitTarget = 44

export const controlHeight = {
  compact: 32,
  default: 44,
  prominent: 52
} as const
