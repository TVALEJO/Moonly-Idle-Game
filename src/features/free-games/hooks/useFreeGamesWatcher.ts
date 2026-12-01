import type { Settings } from '@/features/settings/types'
import type { FreeGameEntry } from '../types'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useFreeGameNotificationsStore } from '@/shared/stores/freeGameNotificationsStore'
import { useFreeGamesStore } from '@/shared/stores/freeGamesStore'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { invoke } from '@/shared/utils/invoke'
import { sendNativeNotification } from '@/shared/utils/nativeNotification'

// Manual-refresh action for `FreeGamesPage`'s own refresh button - reuses the exact same
// `get_free_games` call the watcher's poll below makes, writing into the same `freeGamesStore` so
// both paths stay a single source of truth. Mirrors `fetchGamesList`'s export pattern
// (useGamesListSync.ts) for the same reason: a page-driven manual action and a background sync
// hook both need to trigger the identical fetch/store-write.
export async function fetchFreeGames() {
  const { setLoading, setGames, setError } = useFreeGamesStore.getState()
  setLoading()
  try {
    setGames(await invoke<FreeGameEntry[]>('get_free_games'))
  } catch (error) {
    console.error('Error in (get_free_games):', error)
    setError(String(error))
  }
}

const POLL_INTERVAL_MS = 60 * 60 * 1000
const SEEN_APP_IDS_STORAGE_KEY = 'moonly.freeGames.seenAppIds'

// Discovery has no account concept (see discovery.rs's doc comment), so "seen before" is tracked
// app-wide in localStorage, not per-account - mirrors `main`'s own `freeGamesIds` key
// (handleCheckForFreeGames.ts). Not the same list `useFreeGames.ts`'s page hook keeps in its own
// state: that hook fetches fresh on every page visit for the page's own loading/error UI, while
// this is a long-lived diff against whatever was last seen, for a purpose (notify/auto-redeem
// once) the page hook doesn't need.
function readSeenAppIds() {
  try {
    const raw = localStorage.getItem(SEEN_APP_IDS_STORAGE_KEY)
    return raw ? new Set(JSON.parse(raw) as number[]) : new Set()
  } catch (error) {
    console.error('Error reading seen free-game app ids:', error)
    return new Set()
  }
}

function writeSeenAppIds(appIds: Iterable<number>) {
  try {
    localStorage.setItem(SEEN_APP_IDS_STORAGE_KEY, JSON.stringify(Array.from(appIds)))
  } catch (error) {
    console.error('Error persisting seen free-game app ids:', error)
  }
}

// Mounted once in DashboardShell (never unmounted within /dashboard/*), independent of whether the
// Free Games page is open - this is also what makes `freeGamesStore` already populated by the time
// anyone navigates to that page, instead of the page fetching for itself on every visit (see
// `freeGamesStore`'s own doc comment). Hydrates `freeGameNotificationsStore` from the real
// persisted app-wide setting once (mirrors `useAntiAwayStatus`'s identical hydration effect), then
// - once the active account's owned-games list has finished its first load (see the polling effect
// below) - immediately and on an hourly interval thereafter (matching `main`'s own polling cadence)
// fetches the discovery list into `freeGamesStore`. Diffs it against whatever was last seen to send
// a native OS notification (if enabled) for anything new, and separately attempts auto-redeem
// against the full discovery list (not just what's new - see `autoRedeemForSignedInAccounts`'s own
// doc comment) for every signed-in, gamer-tier, opted-in account. Only the very first fetch flips
// `freeGamesStore.phase` to 'ready' - every subsequent hourly poll writes through
// `setGamesSilently` instead, so a scheduled re-poll can never re-trigger the page's initial
// loading skeleton, mirroring `silentlyRefreshGamesList`'s identical restraint.
export const useFreeGamesWatcher = () => {
  const { t } = useTranslation()
  const setNotificationsEnabled = useFreeGameNotificationsStore(state => state.setEnabled)

  useEffect(() => {
    invoke<Settings>('get_settings')
      .then(settings => setNotificationsEnabled(settings.freeGameNotifications))
      .catch(error => {
        console.error('Error in (get_settings) for free-game-notifications hydration:', error)
      })
    // Intentionally runs once per mount, not per `setNotificationsEnabled` identity change - a
    // one-time hydration from disk, same reasoning as useAntiAwayStatus's identical effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let cancelled = false
    let interval: ReturnType<typeof setInterval> | null = null

    const poll = async () => {
      const store = useFreeGamesStore.getState()
      const isInitialFetch = store.phase === 'loading'
      let games: FreeGameEntry[]
      try {
        games = await invoke<FreeGameEntry[]>('get_free_games')
      } catch (error) {
        console.error('Error in (get_free_games) during watcher poll:', error)
        if (isInitialFetch) store.setError(String(error))
        return
      }

      if (isInitialFetch) {
        store.setGames(games)
      } else {
        store.setGamesSilently(games)
      }

      // `seen` only tracks "has the user already been told about this" - it must stay scoped to
      // the notification below, not to auto-redeem further down. Auto-redeem needs to keep trying
      // on every poll regardless of whether a game was already seen (e.g. auto-redeem got turned
      // on after the game was first discovered, or an earlier claim attempt didn't go through) -
      // gating it on this same diff used to mean a game already marked "seen" silently never got
      // another auto-redeem attempt again, with no error or log to explain why.
      const seen = readSeenAppIds()
      const newGames = games.filter(game => !seen.has(game.appId))
      // Persisted regardless of whether anything is new, so a game that later rotates out of the
      // discovery list and back in isn't treated as new again.
      writeSeenAppIds(games.map(game => game.appId))

      if (newGames.length > 0 && useFreeGameNotificationsStore.getState().enabled) {
        // Filtered against the active account's owned-games cache (same source `useFreeGames.ts`
        // filters the page grid with) so a game the user already owns doesn't trigger an OS
        // notification just because the app-wide discovery scrape has no ownership concept. Safe
        // to read directly (not gated here) because the effect below never starts polling until
        // that cache has finished its first load.
        const ownedAppIds = new Set(useGamesListStore.getState().games.map(game => game.appId))
        const notifiableGames = newGames.filter(game => !ownedAppIds.has(game.appId))
        if (notifiableGames.length > 0) {
          const body =
            notifiableGames.length === 1
              ? t('dashboard.freeGames.notifications.bodyOne', { name: notifiableGames[0].name })
              : t('dashboard.freeGames.notifications.bodyMany', { count: notifiableGames.length })
          sendNativeNotification(t('dashboard.freeGames.notifications.title'), body)
        }
      }
    }

    const startPolling = () => {
      if (cancelled) return
      poll()
      interval = setInterval(poll, POLL_INTERVAL_MS)
    }

    // The owned-games fetch (`useGamesListSync`) and this discovery fetch both kick off around app
    // start, but the discovery scrape has historically resolved first - polling immediately used to
    // read `useGamesListStore.getState().games` while it was still empty, so a game the user
    // already owned looked "unowned" for that first check: a false native notification, plus a
    // gold sidebar icon (`useFreeGames.ts`'s `unownedFreeGames`) until the owned list caught up and
    // silently corrected it. Wait for that first load to finish before ever checking free games at
    // all, so ownership is known-accurate on the very first check instead of racing it.
    // `gamesListStore.phase` only reverts to 'loading' again on a mid-session switch to an
    // account with no cached entry yet (see `useGamesListSync`) - narrow enough that letting the
    // next hourly poll pick up the correct ownership is an acceptable trade-off there, rather than
    // re-gating every single poll on it.
    if (useGamesListStore.getState().phase === 'ready') {
      startPolling()
    } else {
      const unsubscribe = useGamesListStore.subscribe(state => {
        if (state.phase !== 'ready') return
        unsubscribe()
        startPolling()
      })
      return () => {
        cancelled = true
        unsubscribe()
        if (interval) clearInterval(interval)
      }
    }

    return () => {
      cancelled = true
      if (interval) clearInterval(interval)
    }
  }, [t])
}
