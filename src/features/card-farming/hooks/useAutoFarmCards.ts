import type { CardFarmingSettings, GamesWithDropsResult } from '../types'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useAchievementUnlockerStore } from '@/shared/stores/achievementUnlockerStore'
import { useAutoFarmCardsStore } from '@/shared/stores/autoFarmCardsStore'
import { useCardFarmingStore } from '@/shared/stores/cardFarmingStore'
import { getAccountKey, useSessionStore } from '@/shared/stores/sessionStore'
import { useSteamCookiesStore } from '@/shared/stores/steamCookiesStore'
import { logFrontendInfo } from '@/shared/utils/frontendLogging'
import { invoke } from '@/shared/utils/invoke'

// First check shortly after start-up (or after turning the option on), then on a slow schedule:
// card drops only change while games are idled, so checking more often finds nothing new.
export const AUTO_FARM_FIRST_CHECK_MS = 60 * 1000
export const AUTO_FARM_INTERVAL_MS = 30 * 60 * 1000

// Codes that mean there is no usable Steam Community session - worth one warning, not a retry storm.
const SESSION_CODES = new Set([
  'steam_community_session_expired',
  'steam_community_session_failed',
  'steam_community_not_connected',
])

// "Automatically farm cards": while on, periodically looks for owned games with card drops left
// and starts a farming cycle by itself - unless one is already running or the Achievement Unlocker
// is busy (they'd compete for the same idling slots). A local-mode account is only farmed once it
// has connected to Steam Community before (it never opens a sign-in window by itself); a Steam
// Sign-in account always has a session. Mounted once in DashboardShell.
export function useAutoFarmCards() {
  const { t } = useTranslation()
  const account = useSessionStore(state => state.account)
  const accountKey = account ? getAccountKey(account) : null
  const enabled = useAutoFarmCardsStore(state =>
    accountKey ? (state.enabledByAccount[accountKey] ?? false) : false,
  )

  // Load this account's saved toggle.
  useEffect(() => {
    if (!account || !accountKey) return
    invoke<CardFarmingSettings>('get_card_farming_settings', { account })
      .then(settings =>
        useAutoFarmCardsStore.getState().setEnabled(accountKey, settings.autoFarmCards),
      )
      .catch(error => console.error('Error in (get_card_farming_settings):', error))
  }, [account, accountKey])

  useEffect(() => {
    const store = useAutoFarmCardsStore.getState()
    if (!enabled || !account || !accountKey) {
      store.setNextCheckAt(null)
      return
    }

    let warnedAboutSession = false
    let cancelled = false
    let timer: number | undefined

    const schedule = (delay: number) => {
      // A check still awaiting when the option was turned off must not re-arm itself.
      if (cancelled) return
      useAutoFarmCardsStore.getState().setNextCheckAt(Date.now() + delay)
      timer = window.setTimeout(check, delay)
    }

    const check = async () => {
      try {
        if (useCardFarmingStore.getState().state.isFarming) return
        if (useAchievementUnlockerStore.getState().state.isRunning) return
        if (account.mode === 'local' && !useSteamCookiesStore.getState().savedCookies) return

        const { games } = await invoke<GamesWithDropsResult>('get_games_with_drops', {
          account,
          manualCookies: null,
        })
        if (games.length === 0) return

        await invoke('start_farming', { account, manualCookies: null })
        const drops = games.reduce((sum, game) => sum + game.remaining, 0)
        logFrontendInfo('useAutoFarmCards', 'automatic card farming started', {
          games: games.length,
          drops,
        })
        toast.success(t('dashboard.cardFarming.autoFarm.startedToast'), {
          description: t('dashboard.cardFarming.autoFarm.startedDescription', {
            count: games.length,
            drops,
          }),
        })
      } catch (error) {
        const code = String(error)
        console.error('Error in (useAutoFarmCards):', error)
        if (SESSION_CODES.has(code) && !warnedAboutSession) {
          warnedAboutSession = true
          toast.warning(t('dashboard.cardFarming.autoFarm.needsSessionToast'))
        }
      } finally {
        schedule(AUTO_FARM_INTERVAL_MS)
      }
    }

    schedule(AUTO_FARM_FIRST_CHECK_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      useAutoFarmCardsStore.getState().setNextCheckAt(null)
    }
  }, [enabled, account, accountKey, t])
}
