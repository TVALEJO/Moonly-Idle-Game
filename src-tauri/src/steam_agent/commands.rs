use std::collections::HashMap;

use tauri::{AppHandle, State};

use crate::error::AppResult;

use super::manager::{AgentManager, LoginOutcome, QrChallenge};
use super::ownership_settings::{self, OwnershipSettings};
use super::PlayingSession;

/// Starts (or restarts) an agent-mode sign-in for `username`/`password`. Resolves as soon as
/// SteamUtility responds - which may be immediate success, or a guard-code/device-confirmation
/// prompt the caller must resolve via [`agent_submit_guard_code`] before the account is actually
/// logged on.
#[tauri::command]
pub async fn agent_login(
    app_handle: AppHandle,
    manager: State<'_, AgentManager>,
    username: String,
    password: String,
) -> AppResult<LoginOutcome> {
    manager.login(&app_handle, username, password).await
}

/// Starts a QR sign-in attempt and returns its challenge URL to render as a QR code, plus an
/// opaque `sessionKey` the frontend must use to filter subsequent `steam-agent-event`s for this
/// attempt (no username is known yet - see [`AgentManager::begin_qr_login`]). The daemon rotates
/// the challenge URL periodically until scanned; each rotation arrives as a `qr_challenge_url`
/// event on the same `sessionKey`. Resolves into the normal `refresh_token`/`login_failed` events
/// once the mobile app confirms the scan, exactly like [`agent_login`]'s guard-code follow-up.
#[tauri::command]
pub async fn agent_begin_qr_login(
    app_handle: AppHandle,
    manager: State<'_, AgentManager>,
) -> AppResult<QrChallenge> {
    manager.begin_qr_login(&app_handle).await
}

/// Abandons a pending QR attempt identified by `sessionKey` (from a prior [`agent_begin_qr_login`]
/// call) - user hit back/cancel, or the sign-in screen unmounted before a scan completed.
#[tauri::command]
pub async fn agent_cancel_qr_login(
    manager: State<'_, AgentManager>,
    session_key: String,
) -> AppResult<()> {
    manager.cancel_qr_login(&session_key).await;
    Ok(())
}

/// Answers a pending guard-code prompt from a prior [`agent_login`] call for `username`.
///
#[tauri::command]
pub async fn agent_submit_guard_code(
    manager: State<'_, AgentManager>,
    username: String,
    code: String,
) -> AppResult<()> {
    manager.submit_guard_code(&username, code).await
}

/// Resumes a session for `username` using its previously saved refresh token, skipping the
/// interactive credential/guard-code flow. Returns whether the logon succeeded. Fails with
/// `agent_no_saved_credentials` if no token was ever saved for this account.
#[tauri::command]
pub async fn agent_login_with_token(
    app_handle: AppHandle,
    manager: State<'_, AgentManager>,
    username: String,
) -> AppResult<bool> {
    manager.login_with_token(&app_handle, username).await
}

/// Every live agent session's playing-session state (see [`PlayingSession`]), keyed by normalized
/// username - the frontend's initial snapshot; `playing_session` events on `steam-agent-event`
/// keep it current after that.
#[tauri::command]
pub async fn get_agent_playing_sessions(
    manager: State<'_, AgentManager>,
) -> AppResult<HashMap<String, PlayingSession>> {
    Ok(manager.playing_sessions().await)
}

/// Ends the live agent session for `username` and stops its `SteamUtility.exe` process. Does not
/// forget the account's saved refresh token.
#[tauri::command]
pub async fn agent_logout(manager: State<'_, AgentManager>, username: String) -> AppResult<()> {
    manager.logout(&username).await
}



/// Reads this account's saved owned-games scope setting (all content vs. games-only) - agent-mode
/// only, no CLI-mode equivalent (CLI mode always uses the games-only whitelist).
#[tauri::command]
pub async fn agent_get_ownership_settings(
    app_handle: AppHandle,
    manager: State<'_, AgentManager>,
    username: String,
) -> AppResult<OwnershipSettings> {
    let steam_id = manager.steam_id(&username).await?;
    ownership_settings::get(&app_handle, &steam_id).await
}

/// Saves this account's owned-games scope setting. No live-apply step - unlike presence settings,
/// this has no daemon-side effect to push; the frontend triggers a fresh `get_owned_games` fetch
/// itself once the save resolves (see `useAgentOwnershipSettings.ts`).
#[tauri::command]
pub async fn agent_set_ownership_settings(
    app_handle: AppHandle,
    manager: State<'_, AgentManager>,
    username: String,
    settings: OwnershipSettings,
) -> AppResult<OwnershipSettings> {
    let steam_id = manager.steam_id(&username).await?;
    ownership_settings::set(&app_handle, &steam_id, settings).await
}
