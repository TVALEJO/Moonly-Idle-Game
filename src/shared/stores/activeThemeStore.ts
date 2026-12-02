import type { FontPreset } from '@/shared/theme/font'
import { create } from 'zustand'
import { DEFAULT_FONT } from '@/shared/theme/font'

interface ActiveThemeStore {
  // The theme preset key rendering right now, written only by `applyThemePreset()`. An unknown
  // saved key resolves to `default` here, so the picker always highlights what is on screen.
  preset: string
  setPreset: (preset: string) => void
  // The font rendering right now, written by `src/shared/theme/appearance.ts`.
  font: FontPreset
  setFont: (font: FontPreset) => void
}

export const useActiveThemeStore = create<ActiveThemeStore>(set => ({
  preset: 'default',
  setPreset: preset => set({ preset }),
  font: DEFAULT_FONT,
  setFont: font => set({ font }),
}))
