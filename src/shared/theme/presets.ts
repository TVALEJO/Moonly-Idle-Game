import type { TranslationKey } from '@/i18n'
import type { ThemeTokens } from './tokens'

// Moonly Idle's own themes. Every one is a dark theme built on the same lightness ladder as the
// default (`theme.css`'s `[data-theme='dark']` block), only tinted with its own hue and given its
// own accent, so the elevation steps - and with them text contrast - stay exactly as readable as
// the default's. `default` itself is not listed here: it is `theme.css`'s baseline, applied by
// clearing every override (`applyTheme(null)`).
export type ThemePreset = string

interface TintedTheme {
  // OKLCH hue of the tint, 0-360.
  hue: number
  // How strongly the surfaces are tinted (OKLCH chroma). Around 0.02 reads as "coloured dark grey".
  tint: number
  accent: string
  // Text on accent-coloured controls. Light accents need dark text to stay readable.
  accentForeground?: string
  // Shifts the whole ladder darker (negative) or lighter (positive), in OKLCH lightness.
  lift?: number
}

// The default theme's lightness for each tier, measured from its hex values in `theme.css`.
const LADDER = {
  background: 0.155,
  overlay: 0.19,
  surface: 0.205,
  separator: 0.21,
  border: 0.225,
  default: 0.255,
  surfaceTertiary: 0.305,
} as const

function tinted({ hue, tint, accent, accentForeground, lift = 0 }: TintedTheme) {
  const at = (lightness: number, chromaScale = 1) =>
    `oklch(${(lightness + lift).toFixed(3)} ${(tint * chromaScale).toFixed(3)} ${hue})`
  return {
    background: at(LADDER.background, 0.8),
    overlay: at(LADDER.overlay),
    surface: at(LADDER.surface),
    separator: at(LADDER.separator),
    border: at(LADDER.border),
    default: at(LADDER.default),
    surfaceSecondary: at(LADDER.default),
    fieldBackground: at(LADDER.default),
    fieldBorder: at(LADDER.surfaceTertiary),
    surfaceTertiary: at(LADDER.surfaceTertiary),
    scrollbarThumb: at(LADDER.surfaceTertiary),
    scrollbarTrack: 'transparent',
    accent,
    accentForeground,
  }
}

const DARK_TEXT = 'oklch(0.2 0.02 260)'

export const THEME_PRESETS: Record<string, ThemeTokens> = {
  moonly: tinted({ hue: 300, tint: 0.03, accent: 'oklch(0.68 0.17 300)' }),
  midnight: tinted({ hue: 258, tint: 0.032, accent: 'oklch(0.68 0.14 250)' }),
  aurora: tinted({
    hue: 190,
    tint: 0.025,
    accent: 'oklch(0.78 0.12 175)',
    accentForeground: DARK_TEXT,
  }),
  forest: tinted({
    hue: 150,
    tint: 0.022,
    accent: 'oklch(0.74 0.15 150)',
    accentForeground: DARK_TEXT,
  }),
  eclipse: tinted({
    hue: 65,
    tint: 0.018,
    accent: 'oklch(0.8 0.14 75)',
    accentForeground: DARK_TEXT,
  }),
  nebula: tinted({ hue: 345, tint: 0.03, accent: 'oklch(0.7 0.18 350)' }),
  crimson: tinted({ hue: 20, tint: 0.028, accent: 'oklch(0.65 0.19 25)' }),
  oled: tinted({ hue: 270, tint: 0.004, accent: 'oklch(0.7 0.15 290)', lift: -0.155 }),
}

// Presets that need `<html data-theme>` flipped to `'light'`. Moonly has no light theme: the app
// is designed dark-first, and a light theme would need every hardcoded light-on-dark detail
// reviewed before it could ship.
export const LIGHT_THEME_PRESETS: ReadonlySet<string> = new Set()

export function isLightThemePreset(theme: string) {
  return LIGHT_THEME_PRESETS.has(theme)
}

export function isThemePreset(theme: string) {
  return theme === 'default' || Object.hasOwn(THEME_PRESETS, theme)
}

// Order and names shown in the theme picker. `swatch` is what the picker card paints, so it
// always matches the real theme: canvas, card and accent, straight from the tokens above.
export interface ThemeOption {
  key: string
  labelKey: TranslationKey
  swatch: { background: string; surface: string; accent: string }
}

const DEFAULT_SWATCH = { background: '#0b0c0e', surface: '#16171b', accent: 'oklch(0.63 0.15 254)' }

const THEME_LABEL_KEYS: Record<string, TranslationKey> = {
  default: 'dashboard.settings.customization.theme.presets.default',
  moonly: 'dashboard.settings.customization.theme.presets.moonly',
  midnight: 'dashboard.settings.customization.theme.presets.midnight',
  aurora: 'dashboard.settings.customization.theme.presets.aurora',
  forest: 'dashboard.settings.customization.theme.presets.forest',
  eclipse: 'dashboard.settings.customization.theme.presets.eclipse',
  nebula: 'dashboard.settings.customization.theme.presets.nebula',
  crimson: 'dashboard.settings.customization.theme.presets.crimson',
  oled: 'dashboard.settings.customization.theme.presets.oled',
}

export const THEME_OPTIONS: ThemeOption[] = Object.entries(THEME_LABEL_KEYS).map(
  ([key, labelKey]) => {
    const tokens = THEME_PRESETS[key]
    return {
      key,
      labelKey,
      swatch: tokens
        ? {
            background: tokens.background,
            surface: tokens.surface,
            accent: tokens.accent ?? DEFAULT_SWATCH.accent,
          }
        : DEFAULT_SWATCH,
    }
  },
)
