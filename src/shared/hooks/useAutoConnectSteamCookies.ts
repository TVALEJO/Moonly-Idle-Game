import type { SignedInAccount } from '@/shared/stores/sessionStore'
import type { SteamCookiesLike } from '@/shared/stores/steamCookiesStore'
import { useEffect, useRef, useState } from 'react'
import { useSavedSteamCookies } from './useSavedSteamCookies'
import { getAccountKey } from '@/shared/stores/sessionStore'

// Decides whether a feature's `SteamCookiesConnectPanel` needs to be shown at all, or whether the
// page can connect on its own - shared by card-farming and inventory-manager's pages. Connects once
// per account, with no pasted cookies (the backend resolves the session itself, see
// `steam_community::session::resolve`), when:
// - the account is an agent account: its sign-in already yields a web session, so connecting is
//   always automatic;
// - or a local account has a saved session (connected with Steam earlier, or pasted by hand).
// A local account with nothing saved shows the panel, whose "Connect with Steam" button asks first.
// It doesn't retry once attempted - a failed auto-connect just leaves the panel showing, with the
// reason, for the user to retry.
//
// `savedCookies`/`isLoaded` come from `steamCookiesStore` (via `useSavedSteamCookies`), checked
// once per account by `useSteamCookiesSync` in `DashboardShell` rather than fetched fresh on every
// mount. `isChecking`/`isAutoConnecting` let the caller show a neutral loading state instead of the
// connect panel until that check (and any auto-connect it kicks off) has actually settled.
export function useAutoConnectSteamCookies<T extends SteamCookiesLike>(
  account: SignedInAccount | null,
  connect: (manualCookies: T | undefined) => Promise<boolean>,
) {
  const { savedCookies, isLoaded } = useSavedSteamCookies<T>()
  const attemptedKeyRef = useRef<string | null>(null)
  const [isAutoConnecting, setIsAutoConnecting] = useState(false)

  useEffect(() => {
    if (!account || !isLoaded) return
    const accountKey = getAccountKey(account)
    if (attemptedKeyRef.current === accountKey) return
    attemptedKeyRef.current = accountKey

    if (account.mode === 'agent' || savedCookies) {
      setIsAutoConnecting(true)
      connect(undefined).finally(() => setIsAutoConnecting(false))
    }
  }, [account, isLoaded, savedCookies, connect])

  return { isChecking: !isLoaded, isAutoConnecting }
}
