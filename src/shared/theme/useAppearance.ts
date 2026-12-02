import type { Settings } from '@/features/settings/types'
import { useEffect } from 'react'
import { loadSavedBackground, showSavedAppearance } from './appearance'
import { invoke } from '@/shared/utils/invoke'

// Mounted once at the app root (`_app.tsx`). The pre-paint scripts in `_document.tsx` already
// showed the cached theme and font; this reconciles them with settings.json (the source of truth)
// and loads the custom background.
export function useAppearance() {
  useEffect(() => {
    invoke<Settings>('get_settings')
      .then(showSavedAppearance)
      .catch(error => console.error('Error in (get_settings):', error))
    void loadSavedBackground()
  }, [])
}
