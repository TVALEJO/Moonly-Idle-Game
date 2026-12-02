import type { FontPreset } from './font'
import { DEFAULT_FONT, FONT_SIZE_SCALE, FONT_STACKS } from './font'

// `localStorage` key the pre-hydration inline script in `_document.tsx` reads synchronously (and
// `useAppearance.ts` keeps current) so the first paint already shows the right font instead of
// flashing Inter before the settings load resolves.
export const FONT_STORAGE_KEY = 'moonly-font'

// Writes (or clears) `--font-sans`'s inline override on `<html>`, plus `--font-size-scale` for a
// font with a `FONT_SIZE_SCALE` correction. Inline styles win over globals.css's stylesheet rule.
// The default font clears the override, so the element falls back to globals.css's baseline.
export function applyFont(font: FontPreset) {
  const root = document.documentElement
  if (font === DEFAULT_FONT) {
    root.style.removeProperty('--font-sans')
    root.style.removeProperty('--font-size-scale')
    return
  }
  root.style.setProperty('--font-sans', FONT_STACKS[font])
  const scale = FONT_SIZE_SCALE[font]
  if (scale === undefined) {
    root.style.removeProperty('--font-size-scale')
  } else {
    root.style.setProperty('--font-size-scale', String(scale))
  }
}
