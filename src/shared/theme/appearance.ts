import type { Settings } from '@/features/settings/types'
import type { FontPreset } from './font'
import { applyFont, FONT_STORAGE_KEY } from './applyFont'
import { applyThemePreset, THEME_STORAGE_KEY } from './applyTheme'
import { DEFAULT_FONT, isFontPreset } from './font'
import { isThemePreset } from './presets'
import { useActiveThemeStore } from '@/shared/stores/activeThemeStore'
import { useCustomBackgroundStore } from '@/shared/stores/customBackgroundStore'
import { invoke } from '@/shared/utils/invoke'

// Every way the app's look changes goes through here: the start-up load (`useAppearance`) and the
// Personalization settings tab. Each action shows the change at once, saves it, and puts the
// previous look back if saving fails. Actions return the error code string (or `null`), like the
// other settings hooks, so callers can show it without a try/catch of their own.

export interface BackgroundStyle {
  dim: number
  blur: number
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage unavailable - only the pre-paint shortcut is lost, the saved setting still applies.
  }
}

function showTheme(theme: string) {
  const resolved = isThemePreset(theme) ? theme : 'default'
  applyThemePreset(resolved)
  remember(THEME_STORAGE_KEY, resolved)
}

function showFont(font: string) {
  const resolved = isFontPreset(font) ? (font as FontPreset) : DEFAULT_FONT
  applyFont(resolved)
  useActiveThemeStore.getState().setFont(resolved)
  remember(FONT_STORAGE_KEY, resolved)
}

// Applies what settings.json holds - called once on start-up.
export function showSavedAppearance(settings: Settings) {
  showTheme(settings.theme)
  showFont(settings.font)
  useCustomBackgroundStore
    .getState()
    .setStyle({ dim: settings.backgroundDim, blur: settings.backgroundBlur })
}

export async function loadSavedBackground() {
  try {
    const dataUrl = await invoke<string | null>('get_custom_background')
    useCustomBackgroundStore.getState().setDataUrl(dataUrl)
  } catch (error) {
    console.error('Error in (get_custom_background):', error)
  }
}

export async function selectTheme(theme: string) {
  const previous = useActiveThemeStore.getState().preset
  showTheme(theme)
  try {
    await invoke('set_theme', { theme })
    return null
  } catch (error) {
    console.error('Error in (set_theme):', error)
    showTheme(previous)
    return String(error)
  }
}

export async function selectFont(font: FontPreset) {
  const previous = useActiveThemeStore.getState().font
  showFont(font)
  try {
    await invoke('set_font', { font })
    return null
  } catch (error) {
    console.error('Error in (set_font):', error)
    showFont(previous)
    return String(error)
  }
}

export async function saveBackgroundStyle(style: BackgroundStyle) {
  const store = useCustomBackgroundStore.getState()
  const previous = { dim: store.dim, blur: store.blur }
  store.setStyle(style)
  try {
    await invoke('set_background_style', { dim: style.dim, blur: style.blur })
    return null
  } catch (error) {
    console.error('Error in (set_background_style):', error)
    useCustomBackgroundStore.getState().setStyle(previous)
    return String(error)
  }
}

// Saves a picked (already previewed) image together with how it is darkened and blurred, then
// shows it behind the dashboard.
export async function applyBackground(path: string, style: BackgroundStyle) {
  try {
    const { dataUrl } = await invoke<{ dataUrl: string }>('set_custom_background', { path })
    useCustomBackgroundStore.getState().setDataUrl(dataUrl)
  } catch (error) {
    console.error('Error in (set_custom_background):', error)
    return String(error)
  }
  return saveBackgroundStyle(style)
}

export async function removeBackground() {
  try {
    await invoke('clear_custom_background')
    useCustomBackgroundStore.getState().setDataUrl(null)
    return null
  } catch (error) {
    console.error('Error in (clear_custom_background):', error)
    return String(error)
  }
}
