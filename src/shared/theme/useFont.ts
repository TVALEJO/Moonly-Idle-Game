// Portions derived from Steam Game Idler (c) zevnda, Elastic License 2.0 - modified for Moonly Idle.
import { useEffect } from 'react'
import { applyFont, FONT_STORAGE_KEY } from './applyFont'

// Mounted once at the app root. Moonly Idle uses Inter only (Steam Game Idler's alternative fonts
// were a paid feature), so this resets any font override left over in localStorage.
export function useFont() {
  useEffect(() => {
    applyFont(null)
    try {
      localStorage.setItem(FONT_STORAGE_KEY, 'inter')
    } catch {
      // Storage unavailable - Inter is already the active font.
    }
  }, [])
}
