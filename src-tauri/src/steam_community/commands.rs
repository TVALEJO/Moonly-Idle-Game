use tauri::{AppHandle, State};

use crate::error::{AppError, AppResult};
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::steam_agent::AgentManager;

use super::{credentials, session, session::SessionStatus, SteamCookies};

/// `Ok(None)` if `account` has no saved credentials - see `credentials.rs`'s doc comment for why
/// this is never touched by `reset_settings`. A set Moonly obtained by itself comes back with its
/// values blanked: the frontend only needs to know one exists, and the cookie never has to reach
/// the page (manual sets come back as typed, to prefill the form the user pasted them into).
#[tauri::command]
pub async fn get_steam_credentials(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Option<SteamCookies>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    Ok(credentials::get(&steam_id)?.map(|cookies| {
        if cookies.automatic {
            SteamCookies {
                sid: String::new(),
                sls: String::new(),
                sma: None,
                automatic: true,
            }
        } else {
            cookies
        }
    }))
}

/// Connects `account`'s Steam Community session automatically, at the user's request - see
/// `session::connect_automatically`. For a local account this may show Steam's login window and
/// wait for the user to sign in.
#[tauri::command]
pub async fn connect_steam_community(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    session::connect_automatically(&app_handle, &agent_manager, &account, &steam_id).await
}

/// "Sign out and erase everything": removes every Steam web credential Moonly keeps for `account`
/// on this PC - see `session::forget`.
#[tauri::command]
pub async fn forget_steam_web_credentials(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    session::forget(&app_handle, &steam_id).await
}

/// Raw, unvalidated store write - only safe to call once `cookies` are already known-good (e.g.
/// `SteamCookiesConnectPanel`'s manual tab, which only calls this after its own feature-specific
/// `onConnect` - `get_games_with_drops`/`get_inventory`, both routed through `session::resolve` -
/// has already proven them). The Settings modal's Steam Credentials tab has no such prior proof
/// step of its own, so it calls [`validate_and_save_steam_credentials`] instead - never this
/// directly.
#[tauri::command]
pub async fn set_steam_credentials(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    cookies: SteamCookies,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    // The frontend no longer collects a `sessionid` from the user (see `session::resolve`'s doc
    // comment) - never persist whatever placeholder it sent instead of a real one.
    let cookies = SteamCookies {
        sid: session::generate_session_id(),
        automatic: false,
        ..cookies
    };
    let result = credentials::set(&steam_id, &cookies);
    if result.is_ok() {
        tracing::info!(steam_id, "steam community: saved pre-validated credentials");
    }
    result
}

/// The Settings modal's manual-entry tab counterpart to [`set_steam_credentials`] - validates
/// `cookies` against Steam Community first ([`session::validate`]) and only persists them if
/// they actually authenticate, so a mistyped or already-stale paste is never written to the
/// credential store. Also refuses cookies Family View blocks
/// ([`session::ensure_not_family_view_blocked`]), matching what Card Farming/Inventory Manager's
/// own connect panels already reject, so all three save points agree. Deliberately does NOT clear
/// any existing saved credentials on failure, unlike `session::ensure_valid`'s same-looking
/// `LoggedOut` branch - that one exists to self-heal a cookie set already in active use, this one
/// is validating a *candidate* before it's ever saved, so a failed replacement attempt must leave
/// whatever was already saved untouched rather than wiping out a working credential.
#[tauri::command]
pub async fn validate_and_save_steam_credentials(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    cookies: SteamCookies,
) -> AppResult<SteamCookies> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    // Doesn't route through `session::resolve` (see that fn's own doc comment on why manual
    // cookies get their `sessionid` minted fresh there), so it has to do the same override itself.
    let cookies = SteamCookies {
        sid: session::generate_session_id(),
        automatic: false,
        ..cookies
    };
    match session::validate(&steam_id, &cookies).await? {
        SessionStatus::Valid { user } => {
            // A Family View account's cookies are signed in but unusable for Card Farming and
            // Inventory Manager, so they aren't saved (see the fn's own doc comment).
            session::ensure_not_family_view_blocked(&steam_id, &cookies).await?;
            credentials::set(&steam_id, &cookies)?;
            tracing::info!(
                steam_id,
                user = %user,
                "steam community: saved manually-entered credentials from Settings"
            );
            Ok(cookies)
        }
        SessionStatus::LoggedOut => Err(AppError::SteamCommunitySessionExpired(steam_id)),
        SessionStatus::Inconclusive => Err(AppError::SteamCommunitySessionFailed(
            "could not confirm Steam Community session validity".to_string(),
        )),
    }
}

#[tauri::command]
pub async fn clear_steam_credentials(
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    let result = credentials::clear(&steam_id);
    if result.is_ok() {
        tracing::info!(steam_id, "steam community: cleared saved credentials");
    }
    result
}
