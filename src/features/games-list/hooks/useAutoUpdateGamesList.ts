import type { Settings } from '@/features/settings/types'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { silentlyRefreshGamesList } from './useGamesListSync'
import { toast } from '@heroui/react'
import { useAutoUpdateGamesListStore } from '@/shared/stores/autoUpdateGamesListStore'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { invoke } from '@/shared/utils/invoke'

// The built-in Steam Web API key is shared by every Moonly install, so checks with it stay
// infrequent; an account with its own key can be checked more often.
export const SHARED_KEY_INTERVAL_MS = 5 * 60 * 1000
export const OWN_KEY_INTERVAL_MS = 2 * 60 * 1000

// How many new game names a notification lists before summarising the rest as a count.
const NAMES_IN_TOAST = 3

// "Automatically update games list": while enabled, re-checks the active account's library on an
// interval, in the background (no spinner, no skeleton). New games are announced with a toast and
// badged "New" on their cards; removed ones just disappear. Mounted once in DashboardShell, so it
// runs on every page.
export function useAutoUpdateGamesList() {
  const { t } = useTranslation()
  const account = useSessionStore(state => state.account)
  const enabled = useAutoUpdateGamesListStore(state => state.enabled)
  const hasCustomApiKey = useAutoUpdateGamesListStore(state => state.hasCustomApiKey)

  // Load the saved toggle and whether an own API key is set.
  useEffect(() => {
    invoke<Settings>('get_settings')
      .then(settings => {
        const store = useAutoUpdateGamesListStore.getState()
        store.setEnabled(settings.autoUpdateGamesList)
        store.setHasCustomApiKey(Boolean(settings.steamWebApiKey))
      })
      .catch(error => console.error('Error in (get_settings):', error))
  }, [])

  useEffect(() => {
    if (!enabled || !account) return
    const key = getAccountKey(account)

    const check = async () => {
      // A manual refresh or first load is already fetching - nothing to add on top of it.
      if (useGamesListStore.getState().entries[key]?.isRefreshing) return
      const result = await silentlyRefreshGamesList(account)
      if (!result) return
      useAutoUpdateGamesListStore.getState().setLastCheckedAt(Date.now())
      if (result.added.length === 0) return

      const names = result.added
        .slice(0, NAMES_IN_TOAST)
        .map(game => game.name ?? t('dashboard.games.unknownName', { appId: game.appId }))
        .join(', ')
      const more = result.added.length - NAMES_IN_TOAST
      toast.success(t('dashboard.games.autoUpdate.newGamesToast', { count: result.added.length }), {
        description:
          more > 0 ? t('dashboard.games.autoUpdate.newGamesMore', { names, count: more }) : names,
      })
    }

    const interval = window.setInterval(
      check,
      hasCustomApiKey ? OWN_KEY_INTERVAL_MS : SHARED_KEY_INTERVAL_MS,
    )
    return () => window.clearInterval(interval)
  }, [account, enabled, hasCustomApiKey, t])
}
