//! CLI-mode free-game claiming. Steamworks.NET (the local-client backend) has no equivalent of
//! SteamKit2's `RequestFreeLicense` at all - license granting isn't part of the client SDK surface
//! games get - and even if it did, that opcode can't grant a temporarily-100%-discounted paid
//! package anyway (see `free_games/mod.rs`'s module doc comment). So CLI mode always needs a real
//! Steam Store web session to claim through `free_games::store_claim`'s direct POST, which comes
//! from Steam's own login page shown in a Moonly window (`steam_web_login`) the first time an
//! account claims a free game.
//!
//! Every claim after that reuses the same persisted per-account webview profile silently -
//! [`resolve_store_session`] reads the current cookie value from it, confirms it still
//! authenticates, and - if not - lets `steam_web_login::refresh_silently` renew it with no visible
//! window, before ever falling back to a real, visible re-login.

use std::sync::Arc;
use std::time::Duration;

use tauri::AppHandle;

use crate::error::{AppError, AppResult};
use crate::free_games::store_claim::{self, OwnershipCheck};
use crate::free_games::{FreeGameClaimCorrection, FreeGameClaimOutcome};
use crate::local_steam::ownership;
use crate::steam_community::{cookie_header, SteamCookies};
use crate::steam_web_login::{self, STORE};

/// Bounded retry/backoff for [`validate_store_session`] confirming whether a session still
/// authenticates - mirrors `steam_community::session::validate`'s identical shape.
const VALIDATE_MAX_ATTEMPTS: u8 = 2;
const VALIDATE_RETRY_DELAY: Duration = Duration::from_millis(1500);

/// A store cookie set from a `steamLoginSecure` value. `sid` is minted fresh: Steam's CSRF check
/// only needs the submitted `sessionid` to match the cookie sent in the same request. No
/// store-domain machine-auth cookie has been observed to matter, so `sma` stays empty.
fn store_cookies(sls: String) -> SteamCookies {
    SteamCookies {
        sid: crate::steam_community::session::generate_session_id(),
        sls,
        sma: None,
        automatic: true,
    }
}

/// Ensures a valid Steam store session exists in this account's persistent webview profile - a
/// no-op, invisible to the user, if one already does. Otherwise shows the real Steam login page
/// and waits for the user to sign in.
///
/// `pub` so `free_games::commands::ensure_free_games_store_session` can call it directly - turning
/// on free-games auto-redeem for a CLI-mode account establishes the session up front, at the moment
/// the user flips the toggle, rather than a background poll unexpectedly popping up a real login
/// window later. Also used by the settings tab's "Reauthenticate" action.
pub async fn ensure_store_session(app_handle: &AppHandle, steam_id: &str) -> AppResult<()> {
    steam_web_login::ensure_signed_in(app_handle, steam_id, &STORE)
        .await
        .map(|_| ())
}

/// Signs this account's webview profile out of the store. The next claim (or a manual
/// "Reauthenticate") renews it, showing a login window only if Steam's long-lived login is gone.
pub async fn clear_session(app_handle: &AppHandle, steam_id: &str) -> AppResult<()> {
    steam_web_login::sign_out(app_handle, steam_id, &STORE)
        .await
        .map_err(|e| match e {
            AppError::StoreLoginFailed(reason) => AppError::StoreLogoutFailed(reason),
            other => other,
        })
}

enum StoreSessionStatus {
    Valid,
    LoggedOut,
    Inconclusive,
}

/// Whether `cookies` still authenticate against `store.steampowered.com` - checks
/// `store.steampowered.com/account/`, which redirects to a `/login/`-pathed URL when signed out
/// and returns the account page directly (no redirect) when signed in. Retries once on an
/// otherwise-unclear response before giving up as `Inconclusive`, mirroring
/// `steam_community::session::validate`'s identical retry/backoff shape.
async fn validate_store_session(cookies: &SteamCookies) -> AppResult<StoreSessionStatus> {
    let client = store_claim::steam_client(&cookie_header("", cookies))
        .map_err(|e| AppError::StoreLoginFailed(e.to_string()))?;

    for attempt in 0..VALIDATE_MAX_ATTEMPTS {
        let response = client
            .get("https://store.steampowered.com/account/")
            .send()
            .await
            .map_err(|e| AppError::StoreLoginFailed(e.to_string()))?;

        let final_url = response.url().as_str().to_string();
        let status = response.status();
        // Logs the raw signal (not just the branch it resolves to) so an unexpected outcome shows
        // exactly what came back, rather than just "Inconclusive" with nothing to diagnose it from.
        tracing::info!(attempt, %final_url, status = status.as_u16(), "free games: store session validation check");

        if final_url.contains("/login") {
            return Ok(StoreSessionStatus::LoggedOut);
        }
        if status.is_success() {
            return Ok(StoreSessionStatus::Valid);
        }

        if attempt + 1 < VALIDATE_MAX_ATTEMPTS {
            tokio::time::sleep(VALIDATE_RETRY_DELAY).await;
        }
    }

    Ok(StoreSessionStatus::Inconclusive)
}

/// Resolves a ready-to-use Steam store session for `steam_id`'s claim: ensures a login exists at
/// all ([`ensure_store_session`] - a real login window shown only if genuinely needed), validates
/// its cookie, and - only on a confirmed-dead session - renews it silently before ever escalating
/// to a real, visible re-login.
pub async fn resolve_store_session(
    app_handle: &AppHandle,
    steam_id: &str,
) -> AppResult<SteamCookies> {
    let cookies =
        store_cookies(steam_web_login::ensure_signed_in(app_handle, steam_id, &STORE).await?);

    match validate_store_session(&cookies).await? {
        StoreSessionStatus::Valid => {
            tracing::info!(steam_id, "free games: store session valid");
            Ok(cookies)
        }
        // A single ambiguous check isn't worth forcing a re-login over - proceed with what we
        // have, same as `steam_community::session`'s equivalent judgment call.
        StoreSessionStatus::Inconclusive => {
            tracing::warn!(
                steam_id,
                "free games: could not confirm store session validity, proceeding anyway"
            );
            Ok(cookies)
        }
        StoreSessionStatus::LoggedOut => {
            tracing::info!(
                steam_id,
                "free games: store session expired, attempting a silent refresh"
            );
            if let Some(sls) =
                steam_web_login::refresh_silently(app_handle, steam_id, &STORE).await?
            {
                let refreshed = store_cookies(sls);
                if matches!(
                    validate_store_session(&refreshed).await?,
                    StoreSessionStatus::Valid
                ) {
                    tracing::info!(steam_id, "free games: store session silently refreshed");
                    return Ok(refreshed);
                }
            }

            tracing::info!(
                steam_id,
                "free games: silent refresh failed, showing a real sign-in window"
            );
            clear_session(app_handle, steam_id).await?;
            Ok(store_cookies(
                steam_web_login::ensure_signed_in(app_handle, steam_id, &STORE).await?,
            ))
        }
    }
}

/// Claims `app_id` as a free game for the local account identified by `steam_id`, via
/// `free_games::store_claim`'s direct authenticated POST - no webview involved in the claim itself,
/// only in establishing/refreshing the session beforehand ([`resolve_store_session`]).
pub async fn claim(
    app_handle: &AppHandle,
    steam_id: &str,
    app_id: u32,
) -> AppResult<FreeGameClaimOutcome> {
    tracing::info!(steam_id, app_id, "free games: claiming");
    let cookies = resolve_store_session(app_handle, steam_id).await?;
    let cookie_header_value = cookie_header("", &cookies);

    let check_owned: OwnershipCheck = Arc::new(move || {
        Box::pin(async move {
            ownership::check_ownership()
                .await
                .map(|games| games.iter().any(|g| g.app_id == app_id))
        })
    });

    let correction = FreeGameClaimCorrection::Local {
        steam_id: steam_id.to_string(),
        app_id,
    };

    store_claim::claim_via_direct_post(
        app_handle,
        steam_id,
        app_id,
        &cookie_header_value,
        &cookies.sid,
        correction,
        check_owned,
    )
    .await
}
