import type { AccountKey } from './sessionStore'
import { create } from 'zustand'

interface AutoRedeemFreeGamesStore {
  // Which signed-in accounts have "Automatically claim free games" on - loaded per account by
  // `useAutoRedeemFreeGames` and flipped by the Free Games settings toggle right after it saves.
  enabledByAccount: Record<AccountKey, boolean>
  // Bumped after every claim, manual or automatic, so an open history tab reloads.
  historyVersion: number
  setEnabled: (key: AccountKey, enabled: boolean) => void
  bumpHistory: () => void
}

export const useAutoRedeemFreeGamesStore = create<AutoRedeemFreeGamesStore>(set => ({
  enabledByAccount: {},
  historyVersion: 0,
  setEnabled: (key, enabled) =>
    set(state => ({ enabledByAccount: { ...state.enabledByAccount, [key]: enabled } })),
  bumpHistory: () => set(state => ({ historyVersion: state.historyVersion + 1 })),
}))
