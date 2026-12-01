// Portions derived from Steam Game Idler (c) zevnda, Elastic License 2.0 - modified for Moonly Idle.
import type { ThemeTokens } from './tokens'

// Moonly Idle ships only the default theme (`theme.css`'s `[data-theme='dark']` baseline, applied
// by `applyTheme(null)`). Steam Game Idler's extra theme presets were a paid feature and are not
// included; this registry is intentionally empty and is where Moonly Idle's own themes will go.
export type ThemePreset = string

export const THEME_PRESETS: Record<string, ThemeTokens> = {}

// Presets that need `<html data-theme>` flipped to `'light'`. None while only the default exists.
export const LIGHT_THEME_PRESETS: ReadonlySet<string> = new Set()

export function isLightThemePreset(theme: string) {
  return LIGHT_THEME_PRESETS.has(theme)
}
