import { create } from 'zustand'

interface AutoUpdateGamesListStore {
  // Live copy of `settings::Settings.auto_update_games_list`. `useAutoUpdateGamesList` (mounted
  // once in DashboardShell) loads it on start-up; the General settings toggle sets it right after
  // saving, so the polling starts or stops at once.
  enabled: boolean
  // Live copy of `!!settings.steamWebApiKey`: an account with its own Steam Web API key can be
  // checked more often (see `useAutoUpdateGamesList`). Kept current by the API key row's
  // save/clear handlers.
  hasCustomApiKey: boolean
  // When the last automatic check finished, shown under the toggle. `null` until the first one.
  lastCheckedAt: number | null
  setEnabled: (enabled: boolean) => void
  setHasCustomApiKey: (hasCustomApiKey: boolean) => void
  setLastCheckedAt: (lastCheckedAt: number) => void
}

export const useAutoUpdateGamesListStore = create<AutoUpdateGamesListStore>(set => ({
  enabled: false,
  hasCustomApiKey: false,
  lastCheckedAt: null,
  setEnabled: enabled => set({ enabled }),
  setHasCustomApiKey: hasCustomApiKey => set({ hasCustomApiKey }),
  setLastCheckedAt: lastCheckedAt => set({ lastCheckedAt }),
}))
