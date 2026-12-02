import type { TranslationKey } from '@/i18n'
import {
  Inter,
  JetBrains_Mono,
  Lexend,
  Nunito,
  Outfit,
  Poppins,
  Space_Grotesk,
} from 'next/font/google'

// Every font is downloaded once at build time by next/font and shipped inside the app, so
// switching fonts never needs the network. Each sets its own CSS variable on <html> (see
// `FONT_VARIABLE_CLASSNAME`); `applyFont` points Tailwind's `--font-sans` at the chosen one.
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
})
const nunito = Nunito({ subsets: ['latin'], variable: '--font-nunito', display: 'swap' })
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' })
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
})
const lexend = Lexend({ subsets: ['latin'], variable: '--font-lexend', display: 'swap' })
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

export const FONT_VARIABLE_CLASSNAME = [
  inter,
  poppins,
  nunito,
  outfit,
  spaceGrotesk,
  lexend,
  jetbrainsMono,
]
  .map(font => font.variable)
  .join(' ')

const FALLBACK = 'ui-sans-serif, system-ui, sans-serif'

// The full `font-family` value each choice writes to `--font-sans`. `system` uses the operating
// system's own interface font (Segoe UI on Windows, San Francisco on macOS) instead of a bundled one.
export const FONT_STACKS = {
  'inter': `var(--font-inter), ${FALLBACK}`,
  'poppins': `var(--font-poppins), ${FALLBACK}`,
  'nunito': `var(--font-nunito), ${FALLBACK}`,
  'outfit': `var(--font-outfit), ${FALLBACK}`,
  'space-grotesk': `var(--font-space-grotesk), ${FALLBACK}`,
  'lexend': `var(--font-lexend), ${FALLBACK}`,
  'jetbrains-mono': 'var(--font-jetbrains-mono), ui-monospace, monospace',
  'system': 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
} as const

export type FontPreset = keyof typeof FONT_STACKS

export const DEFAULT_FONT: FontPreset = 'inter'

export function isFontPreset(font: string) {
  return Object.hasOwn(FONT_STACKS, font)
}

// Fonts whose glyphs look noticeably bigger than Inter's at the same size are scaled down
// app-wide (through `--font-size-scale`, see globals.css), so layouts keep fitting.
export const FONT_SIZE_SCALE: Partial<Record<FontPreset, number>> = {
  'jetbrains-mono': 0.94,
  'lexend': 0.96,
}

export const FONT_LABEL_KEYS: Record<FontPreset, TranslationKey> = {
  'inter': 'dashboard.settings.customization.font.options.inter',
  'poppins': 'dashboard.settings.customization.font.options.poppins',
  'nunito': 'dashboard.settings.customization.font.options.nunito',
  'outfit': 'dashboard.settings.customization.font.options.outfit',
  'space-grotesk': 'dashboard.settings.customization.font.options.spaceGrotesk',
  'lexend': 'dashboard.settings.customization.font.options.lexend',
  'jetbrains-mono': 'dashboard.settings.customization.font.options.jetbrainsMono',
  'system': 'dashboard.settings.customization.font.options.system',
}
