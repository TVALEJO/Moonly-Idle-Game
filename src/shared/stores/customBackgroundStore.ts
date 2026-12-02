import { create } from 'zustand'

// Mirrors `settings::DEFAULT_BACKGROUND_DIM` in src-tauri/src/settings/mod.rs.
export const DEFAULT_BACKGROUND_DIM = 55
export const MAX_BACKGROUND_DIM = 90
export const MAX_BACKGROUND_BLUR = 20

interface CustomBackgroundStore {
  // The saved background as a `data:` URL (`get_custom_background`), or `null` when none is set or
  // it hasn't loaded yet. Read by `CustomBackground` (the layer behind the dashboard) and the
  // settings preview; written by `src/shared/theme/appearance.ts`.
  dataUrl: string | null
  // How much the theme's canvas colour covers the image, 0-90 (%), and its blur in px, 0-20.
  dim: number
  blur: number
  setDataUrl: (dataUrl: string | null) => void
  setStyle: (style: { dim: number; blur: number }) => void
}

export const useCustomBackgroundStore = create<CustomBackgroundStore>(set => ({
  dataUrl: null,
  dim: DEFAULT_BACKGROUND_DIM,
  blur: 0,
  setDataUrl: dataUrl => set({ dataUrl }),
  setStyle: ({ dim, blur }) => set({ dim, blur }),
}))
