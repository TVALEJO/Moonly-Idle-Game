import type { AccountKey, SignedInAccount } from '@/shared/stores/sessionStore'

// Moonly Idle: no subscription tiers. Agent-mode (SteamKit2) sign-in allows one account at a time,
// the same as Steam Game Idler's free tier; local-mode accounts are limited by Steam itself (one
// signed-in client) and are never counted here.
export const MAX_AGENT_ACCOUNTS = 1

// Which signed-in accounts may be active/switchable: every local-mode account, plus agent-mode
// accounts in add order up to MAX_AGENT_ACCOUNTS. The first account ever added is always allowed.
export function computeAllowedAccountKeys(accounts: Record<AccountKey, SignedInAccount>) {
  const allowed = new Set<AccountKey>()
  let agentCount = 0

  for (const [key, account] of Object.entries(accounts) as [AccountKey, SignedInAccount][]) {
    if (account.mode === 'local') {
      allowed.add(key)
    } else if (agentCount < MAX_AGENT_ACCOUNTS) {
      allowed.add(key)
      agentCount += 1
    }
  }

  return allowed
}
