import type { ThemeTokens } from './tokens'
import { isLightThemePreset, THEME_PRESETS } from './presets'
import { THEME_TOKEN_CSS_VARS } from './tokens'
import { useActiveThemeStore } from '@/shared/stores/activeThemeStore'

// `localStorage` key the pre-hydration inline script in `_document.tsx` reads synchronously (and
// `appearance.ts` keeps current) so the first paint already shows the right theme instead of
// flashing `default` before the settings load resolves.
export const THEME_STORAGE_KEY = 'moonly-theme'

// Writes (or clears) every theme token as an inline custom property on `<html>`. Inline styles win
// over `theme.css`'s stylesheet rules unconditionally. `tokens: null` is the `default` case: it
// clears every override so the element falls back to `theme.css`'s own values.
//
// `colorScheme` flips `<html>`'s `data-theme` attribute so HeroUI's own `--foreground` and
// everything derived from it resolve to the right light/dark values.
export function applyTheme(tokens: ThemeTokens | null, colorScheme: 'dark' | 'light' = 'dark') {
  const root = document.documentElement
  root.dataset.theme = colorScheme
  for (const key of Object.keys(THEME_TOKEN_CSS_VARS) as (keyof ThemeTokens)[]) {
    const cssVar = THEME_TOKEN_CSS_VARS[key]
    // Per key (not just `tokens`): an optional token like `accent` must be cleared when the new
    // preset doesn't set it, or the previous preset's accent would linger.
    const value = tokens?.[key]
    if (value) {
      root.style.setProperty(cssVar, value)
    } else {
      root.style.removeProperty(cssVar)
    }
  }
}

// Applies a named preset end to end: tokens, light/dark scheme and `activeThemeStore`. An unknown
// key falls back to `default`.
export function applyThemePreset(theme: string) {
  const tokens = Object.hasOwn(THEME_PRESETS, theme) ? THEME_PRESETS[theme] : null
  applyTheme(tokens, tokens && isLightThemePreset(theme) ? 'light' : 'dark')
  useActiveThemeStore.getState().setPreset(tokens ? theme : 'default')
}
