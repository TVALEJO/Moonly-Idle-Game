import { openUrl } from '@tauri-apps/plugin-opener'

// Moonly Idle's own homes on the web. Everything the app links to or fetches from lives in the
// public GitHub repo: docs are its README, support is its issue tracker, and updates, the version
// policy and the notifications feed are files published there.
export const REPO_URL = 'https://github.com/TVALEJO/Moonly-Idle-Game'
export const RAW_REPO_URL = 'https://raw.githubusercontent.com/TVALEJO/Moonly-Idle-Game/main'
export const DOCS_URL = `${REPO_URL}#readme`
export const ISSUES_URL = `${REPO_URL}/issues`
export const NEW_ISSUE_URL = `${REPO_URL}/issues/new`
export const RELEASES_URL = `${REPO_URL}/releases`
export const LATEST_RELEASE_URL = `${RELEASES_URL}/latest`
export const TERMS_URL = `${REPO_URL}/blob/main/LICENSE`
export const PRIVACY_URL = `${REPO_URL}/blob/main/PRIVACY.md`
// Help / support entry point (the "Need help?" links). Points at the issue tracker until a
// community server exists.
export const HELP_URL = ISSUES_URL

// Every titlebar/menu/notification external link goes through this rather than calling `openUrl`
// directly, so a failure (no default browser registered, malformed URL) degrades to a console
// error instead of an unhandled rejection surfacing as a crash toast.
export async function openExternalLink(href: string) {
  try {
    await openUrl(href)
  } catch (error) {
    console.error('Error in (openExternalLink):', error)
  }
}
