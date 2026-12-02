//! Where Card Farming and the Inventory Manager get their Steam Community session from, with no
//! copying or pasting by the user. Available to every account, no tiers.
//!
//! - **Agent mode** (Moonly's own sign-in): the daemon mints a fresh web session from the account's
//!   saved refresh token on every call ([`from_agent`]). Nothing extra is stored and no window is
//!   ever shown; when Steam revokes the refresh token, the account's normal re-sign-in prompt
//!   covers it.
//! - **Local mode** (the installed Steam client, which can't hand out a web session): the user
//!   signs in once on Steam's own login page in a Moonly window ([`connect_automatically`],
//!   password or QR). The cookie is saved in the OS credential store, and when it expires it's
//!   renewed silently from the window's persistent profile ([`from_saved`]). Only when Steam's
//!   long-lived login is gone too does the user see "sign in again".
//! - **Manual cookies** stay available as a fallback in both modes.
//!
//! [`forget`] wipes everything for an account in one go. Cookie values are never logged.

use std::time::Duration;

use rand::RngCore;
use regex::Regex;
use tauri::AppHandle;

use crate::error::{AppError, AppResult};
use crate::games::commands::GamesAccount;
use crate::steam_agent::AgentManager;
use crate::steam_web_login;

use super::{cookie_header, credentials, steam_client, SteamCookies};

/// Builds a `sessionid` cookie value - an opaque, client-generated token Steam Community never
/// actually issues (confirmed against other SteamKit2-based bots, which mint
/// their own the same way rather than obtaining one from Steam), 24 lowercase hex chars matching
/// the length/shape of a real browser-issued one. `pub(crate)` (not just this module's own
/// `derive_from_agent_session`) so `steam_agent::AgentManager::claim_free_game` can mint one too -
/// a free-game claim's cookie header needs the exact same shape, for the store domain instead of
/// the community one.
pub(crate) fn generate_session_id() -> String {
    let mut bytes = [0u8; 12];
    rand::thread_rng().fill_bytes(&mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Resolves the cookies a Steam Community call should use.
///
/// `manual` (cookies the user pasted) wins when given and is only validated: a dead manual set
/// has no session behind it to renew, so it's cleared and reported expired ([`ensure_valid`]).
/// Without it, agent mode derives a fresh session ([`from_agent`]) and local mode uses the set
/// saved for the account, renewing it if it expired ([`from_saved`]).
pub async fn resolve(
    app_handle: &AppHandle,
    agent_manager: &AgentManager,
    account: &GamesAccount,
    steam_id: &str,
    manual: Option<SteamCookies>,
) -> AppResult<SteamCookies> {
    match manual {
        Some(cookies) => {
            // `sessionid` is just a CSRF double-submit token - Steam never checks it against
            // anything server-side beyond "does this match the cookie" (see
            // `generate_session_id`), so every manual set gets a freshly minted one.
            let cookies = SteamCookies {
                sid: generate_session_id(),
                automatic: false,
                ..cookies
            };
            tracing::info!(steam_id, "steam community: using manually-supplied cookies");
            ensure_valid(steam_id, cookies).await
        }
        None => match account {
            GamesAccount::Agent { username } => from_agent(agent_manager, username).await,
            GamesAccount::Local { .. } => from_saved(app_handle, steam_id).await,
        },
    }
}

fn automatic_cookies(sls: String) -> SteamCookies {
    SteamCookies {
        sid: generate_session_id(),
        sls,
        sma: None,
        automatic: true,
    }
}

/// A fresh web session minted by the account's agent daemon from its refresh token. Always new,
/// so it skips validation; a revoked refresh token fails here and the account's own re-sign-in
/// flow takes over.
async fn from_agent(agent_manager: &AgentManager, username: &str) -> AppResult<SteamCookies> {
    let session = agent_manager.get_web_session(username).await?;
    tracing::info!("steam community: derived a web session from the agent sign-in");
    Ok(automatic_cookies(session.steam_login_secure))
}

/// The local account's saved cookie set, renewed when it no longer authenticates.
///
/// A set Moonly obtained itself is renewed silently from the sign-in window's profile
/// (`steam_web_login::refresh_silently`) and saved again. A pasted set, or one whose long-lived
/// Steam login is gone too, is cleared and reported expired so the frontend asks to sign in again.
async fn from_saved(app_handle: &AppHandle, steam_id: &str) -> AppResult<SteamCookies> {
    let Some(saved) = credentials::get(steam_id)? else {
        return Err(AppError::SteamCommunityNotConnected(steam_id.to_string()));
    };

    match validate(steam_id, &saved).await? {
        SessionStatus::Valid { .. } => Ok(saved),
        SessionStatus::Inconclusive => Err(AppError::SteamCommunitySessionFailed(
            "could not confirm Steam Community session validity".to_string(),
        )),
        SessionStatus::LoggedOut => {
            if saved.automatic {
                if let Some(renewed) = renew_local(app_handle, steam_id).await? {
                    return Ok(renewed);
                }
            }
            let _ = credentials::clear(steam_id);
            tracing::info!(
                steam_id,
                "steam community: session expired and could not be renewed, saved credentials cleared"
            );
            Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()))
        }
    }
}

/// Renews a local account's session with no window and saves it. `None` when Steam's long-lived
/// login in the profile is gone too.
async fn renew_local(app_handle: &AppHandle, steam_id: &str) -> AppResult<Option<SteamCookies>> {
    let Some(sls) =
        steam_web_login::refresh_silently(app_handle, steam_id, &steam_web_login::COMMUNITY)
            .await?
    else {
        return Ok(None);
    };
    let renewed = automatic_cookies(sls);
    if !matches!(
        validate(steam_id, &renewed).await?,
        SessionStatus::Valid { .. }
    ) {
        return Ok(None);
    }
    credentials::set(steam_id, &renewed)?;
    tracing::info!(steam_id, "steam community: session renewed silently");
    Ok(Some(renewed))
}

/// A replacement for a session that just stopped working mid-task (a farming cycle running for
/// hours outlives one). Agent mode mints a new one; local mode renews silently. Never shows a
/// window: `None` means the user has to sign in again.
pub async fn renew(
    app_handle: &AppHandle,
    agent_manager: &AgentManager,
    account: &GamesAccount,
    steam_id: &str,
) -> AppResult<Option<SteamCookies>> {
    match account {
        GamesAccount::Agent { username } => from_agent(agent_manager, username).await.map(Some),
        GamesAccount::Local { .. } => renew_local(app_handle, steam_id).await,
    }
}

/// Connects the account's Steam Community session with no copying or pasting, at the user's
/// request. Agent mode derives one from the existing sign-in; local mode opens Steam's own login
/// page in a Moonly window (skipped when the account is still signed in there) and saves the
/// result in the OS credential store. Either way the session must authenticate and not be blocked
/// by Family View before it counts as connected.
pub async fn connect_automatically(
    app_handle: &AppHandle,
    agent_manager: &AgentManager,
    account: &GamesAccount,
    steam_id: &str,
) -> AppResult<()> {
    let cookies = match account {
        GamesAccount::Agent { username } => from_agent(agent_manager, username).await?,
        GamesAccount::Local { .. } => automatic_cookies(
            steam_web_login::ensure_signed_in(app_handle, steam_id, &steam_web_login::COMMUNITY)
                .await?,
        ),
    };

    match validate(steam_id, &cookies).await? {
        SessionStatus::Valid { .. } => {}
        SessionStatus::LoggedOut => {
            return Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()))
        }
        SessionStatus::Inconclusive => {
            return Err(AppError::SteamCommunitySessionFailed(
                "could not confirm Steam Community session validity".to_string(),
            ))
        }
    }
    ensure_not_family_view_blocked(steam_id, &cookies).await?;

    if matches!(account, GamesAccount::Local { .. }) {
        credentials::set(steam_id, &cookies)?;
    }
    tracing::info!(steam_id, "steam community: connected automatically");
    Ok(())
}

/// Removes every Steam web credential Moonly keeps for the account on this PC: the saved cookie
/// set and the sign-in window's whole profile (store session included). An agent-mode account's
/// own sign-in is left alone - it's removed by signing that account out.
pub async fn forget(app_handle: &AppHandle, steam_id: &str) -> AppResult<()> {
    credentials::clear(steam_id)?;
    steam_web_login::forget_account(app_handle, steam_id).await
}

/// Whether a resolved cookie set still authenticates against Steam Community. Ported from `main`'s
/// `utils.rs::validate_session` - same two-attempt/1.5s-backoff shape and
/// `account_dropdown`/`steamLoginSecure=deleted` detection, typed onto an enum instead of a raw
/// `serde_json::Value` and reusing this module's own `steam_client`/`cookie_header` helpers instead
/// of building a bespoke client/cookie string.
pub enum SessionStatus {
    Valid {
        user: String,
    },
    LoggedOut,
    /// Steam gave no definitive answer across every attempt (network hiccup, unexpected page
    /// shape) - deliberately not treated as logged-out, so a transient failure never clears a
    /// possibly-still-good credential (matches `main`'s own "Inconclusive" outcome).
    Inconclusive,
}

const VALIDATE_MAX_ATTEMPTS: u8 = 2;
const VALIDATE_RETRY_DELAY: Duration = Duration::from_millis(1500);

/// Whether `response`'s Set-Cookie headers include Steam's own signal that it just revoked this
/// session's `steamLoginSecure` cookie - the one unambiguous "you are logged out" signal
/// [`validate`] relies on. Unlike the `account_dropdown` HTML marker, whose *absence* is only
/// trustworthy across `validate`'s own retry/backoff loop (a bare miss there is `Inconclusive`,
/// not confirmed logout), this header is definitive on a single response - safe to reuse for a
/// single-shot inline check (see `card_farming::scraper`'s per-poll usage) with no retry needed.
pub(crate) fn is_session_revoked(response: &reqwest::Response) -> bool {
    response
        .headers()
        .get_all("set-cookie")
        .iter()
        .any(|value| {
            value
                .to_str()
                .map(|s| s.contains("steamLoginSecure=deleted"))
                .unwrap_or(false)
        })
}

/// Whether `status`/`body` is Steam Community's "Family View" PIN gate page rather than the
/// requested data - confirmed live (2026-08-28) against a real Family-View-enabled account: both
/// `/inventory/{id}/753/6` and `/profiles/{id}/badges/` return HTTP 403 with a `text/html` body
/// containing `<title>Family View</title>` and a
/// `data-featuretarget="parentalunlock"` marker, regardless of which cookie-authenticated endpoint
/// is hit. Checks both the status and a body marker (not status alone) since a bare 403 has other
/// possible causes (a WAF challenge, an unrelated access restriction) that shouldn't be
/// misdiagnosed as Family View. `parentalunlock` is the more specific of the two markers (the
/// `<title>` alone is generic enough it's not worth a second, redundant check).
pub(crate) fn is_family_view_blocked(status: reqwest::StatusCode, body: &str) -> bool {
    status == reqwest::StatusCode::FORBIDDEN && body.contains("parentalunlock")
}

/// Fails with `AppError::FamilyViewRestricted` if Family View's PIN gate blocks this account's
/// Steam Community pages. Used by the Settings tab's save paths: [`validate`] only reads the
/// Steam Community home page, which Family View doesn't gate, so without this a Family View
/// account saved fine in Settings and only hit the gate later in Card Farming/Inventory Manager.
/// Probes the badge overview, the first page Card Farming reads.
///
/// Only a confirmed gate fails the save. A probe that can't complete (network error, unreadable
/// body) is logged and treated as not blocked - the session itself is already proven, and both
/// features run the same check on every fetch, so a real gate is still caught on first use.
pub async fn ensure_not_family_view_blocked(
    steam_id: &str,
    cookies: &SteamCookies,
) -> AppResult<()> {
    let client =
        steam_client().map_err(|e| AppError::SteamCommunitySessionFailed(e.to_string()))?;
    let response = match client
        .get(format!(
            "https://steamcommunity.com/profiles/{steam_id}/badges/?l=english"
        ))
        .header("Cookie", cookie_header(steam_id, cookies))
        .send()
        .await
    {
        Ok(response) => response,
        Err(e) => {
            tracing::warn!(steam_id, error = %e, "steam community: Family View probe failed, assuming not blocked");
            return Ok(());
        }
    };
    let status = response.status();
    let body = match response.text().await {
        Ok(body) => body,
        Err(e) => {
            tracing::warn!(steam_id, error = %e, "steam community: Family View probe body unreadable, assuming not blocked");
            return Ok(());
        }
    };
    if is_family_view_blocked(status, &body) {
        tracing::warn!(
            steam_id,
            "steam community: credentials blocked by Family View"
        );
        return Err(AppError::FamilyViewRestricted(steam_id.to_string()));
    }
    Ok(())
}

pub async fn validate(steam_id: &str, cookies: &SteamCookies) -> AppResult<SessionStatus> {
    let client =
        steam_client().map_err(|e| AppError::SteamCommunitySessionFailed(e.to_string()))?;
    let cookie_value = cookie_header(steam_id, cookies);

    let logged_in_block = Regex::new(
        r#"<div\s+class="popup_block_new"\s+id="account_dropdown"\s+style="display:\s*none;"#,
    )
    .expect("static regex is always valid");
    let username_link = Regex::new(
        r#"<a\s+href="https://steamcommunity\.com/(id|profiles)/[^"]*"\s+data-miniprofile="\d+">([^<]+)</a>"#,
    )
    .expect("static regex is always valid");

    for attempt in 0..VALIDATE_MAX_ATTEMPTS {
        let response = client
            .get("https://steamcommunity.com/?l=english")
            .header("Cookie", &cookie_value)
            .send()
            .await
            .map_err(|e| AppError::SteamCommunitySessionFailed(e.to_string()))?;

        let session_revoked = is_session_revoked(&response);

        let html = response
            .text()
            .await
            .map_err(|e| AppError::SteamCommunitySessionFailed(e.to_string()))?;

        if logged_in_block.is_match(&html) {
            if let Some(captures) = username_link.captures(&html) {
                return Ok(SessionStatus::Valid {
                    user: captures[2].to_string(),
                });
            }
        }

        if session_revoked {
            return Ok(SessionStatus::LoggedOut);
        }

        if attempt + 1 < VALIDATE_MAX_ATTEMPTS {
            tokio::time::sleep(VALIDATE_RETRY_DELAY).await;
        }
    }

    Ok(SessionStatus::Inconclusive)
}

/// Confirms a manually-pasted cookie set still authenticates before handing it back. A pasted set
/// has no session behind it to renew (unlike an automatic one, see [`from_saved`]), so a definitive
/// [`SessionStatus::LoggedOut`] clears the saved credentials (so the next connect starts clean
/// instead of retrying the same dead cookies) and returns `AppError::SteamCommunitySessionExpired`
/// so the frontend asks the user to reconnect rather than showing a generic error.
async fn ensure_valid(steam_id: &str, cookies: SteamCookies) -> AppResult<SteamCookies> {
    match validate(steam_id, &cookies).await? {
        SessionStatus::Valid { user } => {
            tracing::info!(steam_id, user = %user, "steam community: session is valid");
            Ok(cookies)
        }
        SessionStatus::Inconclusive => {
            tracing::warn!(
                steam_id,
                "steam community: could not confirm session validity, treating as transient"
            );
            Err(AppError::SteamCommunitySessionFailed(
                "could not confirm Steam Community session validity".to_string(),
            ))
        }
        SessionStatus::LoggedOut => {
            let _ = credentials::clear(steam_id);
            tracing::info!(
                steam_id,
                "steam community: session expired, saved credentials cleared"
            );
            Err(AppError::SteamCommunitySessionExpired(steam_id.to_string()))
        }
    }
}
