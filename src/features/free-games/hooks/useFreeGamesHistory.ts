import type { FreeGameHistoryEntry } from '../types'
import { useCallback, useEffect, useState } from 'react'
import { useAutoRedeemFreeGamesStore } from '@/shared/stores/autoRedeemFreeGamesStore'
import { useSessionStore } from '@/shared/stores/sessionStore'
import { invoke } from '@/shared/utils/invoke'

// The active account's claim history (newest first), reloaded whenever a claim finishes
// (`historyVersion`) or the account changes.
export const useFreeGamesHistory = () => {
  const account = useSessionStore(state => state.account)
  const historyVersion = useAutoRedeemFreeGamesStore(state => state.historyVersion)
  const [entries, setEntries] = useState<FreeGameHistoryEntry[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isClearing, setIsClearing] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)

  useEffect(() => {
    if (!account) return
    let cancelled = false
    invoke<FreeGameHistoryEntry[]>('get_free_games_history', { account })
      .then(next => {
        if (cancelled) return
        setEntries(next)
        setErrorCode(null)
      })
      .catch(error => {
        console.error('Error in (get_free_games_history):', error)
        if (!cancelled) setErrorCode(String(error))
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [account, historyVersion])

  const clear = useCallback(async () => {
    if (!account) return
    setIsClearing(true)
    try {
      await invoke('clear_free_games_history', { account })
      setEntries([])
    } catch (error) {
      console.error('Error in (clear_free_games_history):', error)
      setErrorCode(String(error))
    } finally {
      setIsClearing(false)
    }
  }, [account])

  return { entries, isLoading, isClearing, errorCode, clear }
}
