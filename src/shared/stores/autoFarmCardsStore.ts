import type { AccountKey } from './sessionStore'
import { create } from 'zustand'

interface AutoFarmCardsStore {
  // Which accounts have "Automatically farm cards" on - loaded per account by `useAutoFarmCards`
  // and flipped by the Card Farming settings toggle right after it saves.
  enabledByAccount: Record<AccountKey, boolean>
  // When the next automatic check runs for the active account (null when off), shown under the
  // toggle.
  nextCheckAt: number | null
  setEnabled: (key: AccountKey, enabled: boolean) => void
  setNextCheckAt: (nextCheckAt: number | null) => void
}

export const useAutoFarmCardsStore = create<AutoFarmCardsStore>(set => ({
  enabledByAccount: {},
  nextCheckAt: null,
  setEnabled: (key, enabled) =>
    set(state => ({ enabledByAccount: { ...state.enabledByAccount, [key]: enabled } })),
  setNextCheckAt: nextCheckAt => set({ nextCheckAt }),
}))
