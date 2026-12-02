import type { SignedInAccount } from '@/shared/stores/sessionStore'
import type { TFunction } from 'i18next'
import type { FreeGameClaimOutcome, FreeGameEntry, FreeGamesSettings } from '../types'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { fetchGamesList } from '@/features/games-list/hooks/useGamesListSync'
import { useAutoRedeemFreeGamesStore } from '@/shared/stores/autoRedeemFreeGamesStore'
import { useFreeGamesStore } from '@/shared/stores/freeGamesStore'
import { useGamesListStore } from '@/shared/stores/gamesListStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { logFrontendInfo } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'
import { sendNativeNotification } from '@/shared/utils/nativeNotification'

async function redeem(account: SignedInAccount, game: FreeGameEntry, t: TFunction) {
  try {
    const outcome = await invoke<FreeGameClaimOutcome>('claim_free_game', {
      account,
      appId: game.appId,
      name: game.name,
      automatic: true,
    })
    logFrontendInfo('useAutoRedeemFreeGames', 'automatic claim resolved', {
      appId: game.appId,
      outcome: outcome.outcome,
    })
    if (outcome.outcome === 'granted') {
      toast.success(t('dashboard.freeGames.autoRedeem.claimedToast', { name: game.name }))
      sendNativeNotification(
        t('dashboard.freeGames.autoRedeem.claimedTitle'),
        t('dashboard.freeGames.autoRedeem.claimedToast', { name: game.name }),
      )
      fetchGamesList(account)
    } else if (outcome.outcome === 'failed') {
      toast.warning(t('dashboard.freeGames.autoRedeem.failedToast', { name: game.name }))
    }
  } catch (error) {
    console.error('Error in (useAutoRedeemFreeGames):', error)
    toast.warning(t('dashboard.freeGames.autoRedeem.failedToast', { name: game.name }))
  } finally {
    useAutoRedeemFreeGamesStore.getState().bumpHistory()
  }
}

// "Automatically claim free games": for every signed-in account with the option on, claims each
// listed free game the account doesn't own yet - right after the option is turned on, and again
// whenever `useFreeGamesWatcher` fetches the list (hourly, or a manual refresh). Each game gets one
// try per fetched list, so a failed claim is retried on the next fetch rather than in a loop.
// Claims run one at a time so several new games never hit Steam at once. Every result lands in the
// account's claim history (`claim_free_game` records it). Mounted once in DashboardShell.
export function useAutoRedeemFreeGames() {
  const { t } = useTranslation()
  const accounts = useSessionStore(state => state.accounts)
  const freeGames = useFreeGamesStore(state => state.games)
  const ownedEntries = useGamesListStore(state => state.entries)
  const enabledByAccount = useAutoRedeemFreeGamesStore(state => state.enabledByAccount)
  const attempted = useRef(new Set<string>())
  const attemptedFor = useRef<FreeGameEntry[] | null>(null)
  const queue = useRef(Promise.resolve())

  // Load each signed-in account's saved toggle once.
  useEffect(() => {
    for (const [key, account] of Object.entries(accounts)) {
      if (key in useAutoRedeemFreeGamesStore.getState().enabledByAccount) continue
      invoke<FreeGamesSettings>('get_free_games_settings', { account })
        .then(settings =>
          useAutoRedeemFreeGamesStore.getState().setEnabled(key, settings.autoRedeem),
        )
        .catch(error => console.error('Error in (get_free_games_settings):', error))
    }
  }, [accounts])

  useEffect(() => {
    // A freshly fetched list gives every game another try.
    if (attemptedFor.current !== freeGames) {
      attempted.current.clear()
      attemptedFor.current = freeGames
    }
    if (freeGames.length === 0) return

    for (const account of Object.values(accounts)) {
      const key = getAccountKey(account)
      if (!enabledByAccount[key]) continue
      // Wait for a library that is still loading, so an owned game isn't claimed again. An account
      // with no loaded library at all (not opened this session) is still covered: the claim checks
      // ownership with Steam first and an owned game is skipped without being recorded.
      const owned = ownedEntries[key]
      if (owned?.phase === 'loading') continue
      const ownedAppIds = new Set(owned?.games.map(game => game.appId) ?? [])

      for (const game of freeGames) {
        const attemptKey = `${key}:${game.appId}`
        if (ownedAppIds.has(game.appId) || attempted.current.has(attemptKey)) continue
        attempted.current.add(attemptKey)
        queue.current = queue.current.then(() => redeem(account, game, t))
      }
    }
  }, [accounts, enabledByAccount, freeGames, ownedEntries, t])
}
