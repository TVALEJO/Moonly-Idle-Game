// Portions derived from Steam Game Idler (c) zevnda, Elastic License 2.0 - modified for Moonly Idle.
import { Inter } from 'next/font/google'

// Moonly Idle ships Inter only. Steam Game Idler's alternative fonts were a paid feature and are
// not included.
export const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
})

export const FONT_VARIABLE_CLASSNAME = inter.variable

export const FONT_CSS_VARS = {
  inter: '--font-inter',
} as const

export type FontPreset = keyof typeof FONT_CSS_VARS

export const FONT_SIZE_SCALE: Partial<Record<FontPreset, number>> = {}
