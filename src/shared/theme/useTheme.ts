// Portions derived from Steam Game Idler (c) zevnda, Elastic License 2.0 - modified for Moonly Idle.
import { useEffect } from 'react'
import { applyThemePreset, THEME_STORAGE_KEY } from './applyTheme'

// Mounted once at the app root (`_app.tsx`). Moonly Idle has a single theme for now, so this just
// makes sure the default is applied and any stale preset left in localStorage is cleared.
export function useTheme() {
  useEffect(() => {
    applyThemePreset('default')
    try {
      localStorage.setItem(THEME_STORAGE_KEY, 'default')
    } catch {
      // Storage unavailable - the default theme is already applied, nothing else to do.
    }
  }, [])
}
