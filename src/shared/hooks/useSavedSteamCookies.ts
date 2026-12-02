import type { SteamCookiesLike } from '@/shared/stores/steamCookiesStore'
import { useCallback } from 'react'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { useSteamCookiesStore } from '@/shared/stores/steamCookiesStore'
import { invoke } from '@/shared/utils/invoke'

// Thin reader/writer over `steamCookiesStore` - the actual check happens once per account in
// `useSteamCookiesSync` (mounted in `DashboardShell`, see its own doc comment), not here. Kept as
// its own hook (rather than every caller reading the store directly) since `save`/`clear`/
// `connectAutomatically` also persist to the OS credential store, not just local state - shared by the Settings
// modal's Steam Credentials tab and every feature-page cookie prompt (CardFarmingStartPanel/
// InventoryConnectPanel via SteamCookiesConnectPanel) so a manual set entered - or cleared - on any
// one of those screens is reflected on the others too, instead of three independent credential
// silos. `T` is each caller's own local `SteamCookies` type - those types stay per-feature by
// existing precedent, this hook works structurally rather than forcing one shared nominal type.
export function useSavedSteamCookies<T extends SteamCookiesLike>() {
  const account = useSessionStore(state => state.account)
  const isLoaded = useSteamCookiesStore(state => state.isChecked)
  const savedCookies = useSteamCookiesStore(state => state.savedCookies) as T | null

  // Fire-and-forget: the caller already has the cookies the user just typed, so a save failure
  // here isn't worth blocking or erroring the caller's own start/connect action over - worst case
  // it's simply not remembered for next time (logged for diagnosis either way). Updates the store
  // immediately (not just on the invoke's success) so every other consumer (the connect panels,
  // the other settings/page instances) reflects the new value right away.
  const save = useCallback(
    (cookies: T) => {
      if (!account) return
      const key = getAccountKey(account)
      useSteamCookiesStore.getState().updateEntry(key, { isChecked: true, savedCookies: cookies })
      invoke('set_steam_credentials', { account, cookies }).catch(error =>
        console.error('Error in (set_steam_credentials):', error),
      )
    },
    [account],
  )

  // "Connect with Steam": lets the backend obtain and save the session itself
  // (`connect_steam_community` - may show Steam's own login window for a local account). On success
  // the store records that a session exists without ever holding its value. Returns the error code
  // string (not a thrown error), like `clear`.
  const connectAutomatically = useCallback(async (): Promise<string | null> => {
    if (!account) return null
    try {
      await invoke('connect_steam_community', { account })
      if (account.mode === 'local') {
        const connected = { sid: '', sls: '', automatic: true } as T
        useSteamCookiesStore
          .getState()
          .updateEntry(getAccountKey(account), { isChecked: true, savedCookies: connected })
      }
      return null
    } catch (error) {
      console.error('Error in (connect_steam_community):', error)
      return String(error)
    }
  }, [account])

  // "Sign out and erase everything": removes the saved session and the Steam sign-in window's whole
  // profile from this PC (`forget_steam_web_credentials`). Awaited by every caller - a failed delete
  // needs to surface a real error rather than silently leaving credentials that look erased.
  // Returns the error code string (not a thrown error) so callers can feed it straight into their
  // own error display without a try/catch of their own.
  const clear = useCallback(async (): Promise<string | null> => {
    if (!account) return null
    try {
      const key = getAccountKey(account)
      await invoke('forget_steam_web_credentials', { account })
      useSteamCookiesStore.getState().updateEntry(key, { isChecked: true, savedCookies: null })
      return null
    } catch (error) {
      console.error('Error in (forget_steam_web_credentials):', error)
      return String(error)
    }
  }, [account])

  return { savedCookies, isLoaded, save, clear, connectAutomatically }
}
