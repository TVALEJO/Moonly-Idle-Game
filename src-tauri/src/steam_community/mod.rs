//! Steam Community session cookies (`sid`/`sls`/`sma`) and the HTTP-client/cookie-header plumbing
//! shared by every feature that authenticates against `steamcommunity.com` via cookie auth rather
//! than either sign-in backend's own session. `card_farming` (badge/gamecards pages) and
//! `inventory` (inventory/market pages) both use it, through the same automatic-or-manual
//! resolution flow in [`session`].

pub mod commands;
pub mod credentials;
pub mod session;

use reqwest::header::{HeaderMap, HeaderValue, ACCEPT, ACCEPT_LANGUAGE, USER_AGENT};
use reqwest::Client;
use serde::{Deserialize, Serialize};

const STEAM_USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/// Steam Community session cookies - pasted manually by the user, read from a Moonly sign-in
/// window (`steam_web_login`), or derived from an agent-mode account's live daemon session (see
/// [`session`]). `sma` is the optional `steamMachineAuth{steamId}` cookie (only set for accounts
/// with a pending Steam Guard machine confirmation).
///
/// `automatic` marks a set Moonly obtained by itself rather than one the user pasted. Its value is
/// never sent back to the frontend (see `commands::get_steam_credentials`), and an expired one is
/// renewed instead of dropped.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamCookies {
    pub sid: String,
    pub sls: String,
    pub sma: Option<String>,
    #[serde(default)]
    pub automatic: bool,
}

/// Never prints the values: `steamLoginSecure` and `steamMachineAuth` are bearer credentials, and a
/// `{:?}` in a log line would write them to the log file.
impl std::fmt::Debug for SteamCookies {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SteamCookies")
            .field("sls", &"<redacted>")
            .field("sma", &self.sma.as_ref().map(|_| "<redacted>"))
            .field("automatic", &self.automatic)
            .finish()
    }
}

/// A plain `reqwest` client with the header set `steamcommunity.com` expects from a real browser -
/// shared by every cookie-authenticated scrape/action (`card_farming::scraper`,
/// `inventory::scraper`), since the session-acquisition webview's own cookie jar isn't usable here
/// (a plain `reqwest` client authenticates via the literal cookie *values* instead - see
/// `session`'s doc comment).
pub fn steam_client() -> reqwest::Result<Client> {
    let mut headers = HeaderMap::new();
    headers.insert(USER_AGENT, HeaderValue::from_static(STEAM_USER_AGENT));
    headers.insert(
        ACCEPT,
        HeaderValue::from_static("text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"),
    );
    headers.insert(ACCEPT_LANGUAGE, HeaderValue::from_static("en-US,en;q=0.9"));

    Client::builder().default_headers(headers).build()
}

/// Builds the `Cookie` header value Steam Community expects.
///
/// Deliberately never sends a `steamparental` cookie. The pre-rewrite app sent the `sma` value
/// under that name too (one shared "steamParental/steamMachineAuth" field), so pasting a Family
/// View unlock cookie there got past Steam's PIN gate. That path was dropped on purpose: a
/// Gamer-tier agent-mode account can't paste cookies at all, so the one fix that works for every
/// mode and tier is "disable Family View" (`AppError::FamilyViewRestricted`'s message). Don't
/// reintroduce it without a way to supply it for every account type.
pub fn cookie_header(steam_id: &str, cookies: &SteamCookies) -> String {
    match &cookies.sma {
        Some(sma) => format!(
            "sessionid={}; steamLoginSecure={}; steamMachineAuth{}={}",
            cookies.sid, cookies.sls, steam_id, sma
        ),
        None => format!(
            "sessionid={}; steamLoginSecure={}",
            cookies.sid, cookies.sls
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cookies(sma: Option<&str>) -> SteamCookies {
        SteamCookies {
            sid: "sid".to_string(),
            sls: "sls".to_string(),
            sma: sma.map(str::to_string),
            automatic: false,
        }
    }

    #[test]
    fn sends_machine_auth_under_its_own_name_only() {
        assert_eq!(
            cookie_header("765", &cookies(Some("sma"))),
            "sessionid=sid; steamLoginSecure=sls; steamMachineAuth765=sma"
        );
    }

    /// See `cookie_header`'s doc comment for why Family View unlocking was dropped on purpose.
    #[test]
    fn never_sends_a_steamparental_cookie() {
        assert!(!cookie_header("765", &cookies(Some("sma"))).contains("steamparental"));
        assert!(!cookie_header("765", &cookies(None)).contains("steamparental"));
    }
}
