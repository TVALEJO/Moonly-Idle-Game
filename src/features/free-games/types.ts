// Mirrors src-tauri/src/free_games/mod.rs's `FreeGameEntry`/`FreeGameClaimOutcome` (serde
// `rename_all = "camelCase"` / `rename_all_fields = "camelCase"`, `tag = "outcome"`).
export interface FreeGameEntry {
  appId: number
  name: string
}

export type FreeGameClaimOutcome =
  { outcome: 'granted' } | { outcome: 'alreadyOwned' } | { outcome: 'failed'; reason: string }

// Mirrors src-tauri/src/free_games/settings.rs's `FreeGamesSettings`.
export interface FreeGamesSettings {
  autoRedeem: boolean
}

// Mirrors src-tauri/src/free_games/history.rs's `HistoryEntry`.
export interface FreeGameHistoryEntry {
  appId: number
  name: string
  claimedAtMs: number
  status: 'claimed' | 'failed'
  // Steam's message or an error code, only for a failed claim.
  reason: string | null
  // True when auto-redeem claimed it, false for a manual Claim click.
  automatic: boolean
}
