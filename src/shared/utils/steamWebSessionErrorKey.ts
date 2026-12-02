import type { TranslationKey } from '@/i18n'

// Messages for a failed "Connect with Steam" (`connect_steam_community`) or "Sign out and erase
// everything" (`forget_steam_web_credentials`). Shared by every surface that shows those buttons
// (SteamCookiesConnectPanel), so the same failure reads the same everywhere.
const KNOWN_ERROR_KEYS: Record<string, TranslationKey> = {
  // The sign-in window was closed or timed out, or Steam gave no clear answer.
  steam_community_session_failed: 'common.steamWebSession.errors.connectFailed',
  steam_community_session_expired: 'common.steamWebSession.errors.expired',
  steam_community_not_connected: 'common.steamWebSession.errors.notConnected',
  family_view_restricted: 'dashboard.cardFarming.errors.familyViewRestricted',
  steam_credentials_store_io_failed: 'dashboard.settings.steamCredentials.errors.storeIoFailed',
  agent_session_not_found: 'common.errors.sessionNotFound',
  agent_request_timeout: 'common.errors.timeout',
  agent_process_exited: 'common.errors.processExited',
  agent_steam_id_unknown: 'common.errors.steamIdUnknown',
}

const FALLBACK_KEY: TranslationKey = 'common.steamWebSession.errors.connectFailed'

export const steamWebSessionErrorKey = (code: string) => KNOWN_ERROR_KEYS[code] ?? FALLBACK_KEY
