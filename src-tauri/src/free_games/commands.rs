use tauri::{AppHandle, State};

use crate::error::AppResult;
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::local_steam;
use crate::steam_agent::AgentManager;

use super::history::{self, HistoryEntry};
use super::settings::{self, FreeGamesSettings};
use super::{discovery, FreeGameClaimOutcome, FreeGameEntry};

/// No account param - this is public, anonymous data with no per-account meaning (see
/// `discovery.rs`). Uncached in Rust, matching `main`: it's a live external list, unlike
/// owned-games/favorites, and doesn't belong in the same per-SteamID64 cache convention. The
/// frontend does its own polling/filtering against already-loaded owned-games state.
#[tauri::command]
pub async fn get_free_games() -> AppResult<Vec<FreeGameEntry>> {
    discovery::discover().await
}

/// Claims a free game for `account`'s currently-signed-in Steam account. One command for both
/// sign-in modes, branching internally - the two modes' mechanics are genuinely different (see
/// `mod.rs`'s doc comment), not just a different backend call with the same shape.
///
/// Every claimed or failed result is written to the account's history (`history.rs`). `name` is
/// the game's display name for that history, and `automatic` marks auto-redeem claims.
#[tauri::command]
pub async fn claim_free_game(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
    name: Option<String>,
    automatic: Option<bool>,
) -> AppResult<FreeGameClaimOutcome> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await.ok();
    // Cloned before the match consumes `account` by value - kept only so the log lines below can
    // identify which account a claim outcome belongs to (there was previously no account
    // identifier in this log line at all, which made a background account's claim indistinguishable
    // from the currently-active one when diagnosing an auto-redeem issue).
    let account_for_log = account.clone();
    let outcome = match account {
        GamesAccount::Agent { username } => {
            agent_manager
                .claim_free_game(&app_handle, &username, app_id)
                .await
        }
        GamesAccount::Local { steam_id } => {
            local_steam::free_game_claim::claim(&app_handle, &steam_id, app_id).await
        }
    };
    // Both modes' claim methods already log their own step-by-step detail (session
    // resolution, the direct claim POST, ownership confirmation) - logging the resolved outcome
    // here covers both modes uniformly in one place, at the shared command surface.
    match &outcome {
        Ok(result) => {
            tracing::info!(account = ?account_for_log, app_id, outcome = ?result, "free games: claim resolved")
        }
        Err(e) => {
            // Both the short code (`e.code()`, what the frontend matches on for
            // `errorDocsHref`/toast copy) and the full `Display` detail (`%e`, the actual
            // descriptive reason - e.g. which stage of sub-id resolution/the claim POST failed and
            // why) - the code alone doesn't say enough to diagnose a failure the first time this
            // path runs against a real live promo.
            tracing::warn!(account = ?account_for_log, app_id, code = %e.code(), error = %e, "free games: claim errored")
        }
    }
    let name = name.unwrap_or_else(|| format!("App {app_id}"));
    if let (Some(steam_id), Some(entry)) = (
        steam_id,
        history::entry_for(app_id, name, automatic.unwrap_or(false), &outcome),
    ) {
        if let Err(e) = history::record(&app_handle, &steam_id, entry).await {
            tracing::warn!(app_id, error = %e, "free games: failed to record claim history");
        }
    }
    outcome
}

#[tauri::command]
pub async fn get_free_games_settings(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<FreeGamesSettings> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    settings::get(&app_handle, &steam_id).await
}

#[tauri::command]
pub async fn set_free_games_settings(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    settings: FreeGamesSettings,
) -> AppResult<FreeGamesSettings> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    settings::set(&app_handle, &steam_id, settings).await
}

#[tauri::command]
pub async fn get_free_games_history(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Vec<HistoryEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    history::get(&app_handle, &steam_id).await
}

#[tauri::command]
pub async fn clear_free_games_history(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    history::clear(&app_handle, &steam_id).await
}

/// Called when Steam later confirms a claim first reported as failed
/// (`FREE_GAME_CLAIM_CORRECTED_EVENT`), so the history shows it as claimed.
#[tauri::command]
pub async fn mark_free_game_claimed(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    history::mark_claimed(&app_handle, &steam_id, app_id).await
}

/// Establishes (or refreshes) this account's persisted Steam store session - a no-op for agent
/// mode, which derives fresh claim cookies on demand from its live daemon session instead
/// (`AgentManager::claim_free_game`, see `mod.rs`'s doc comment). For a CLI-mode account, this is
/// what the frontend calls the moment the user turns free-games auto-redeem *on*, so any real,
/// interactive sign-in happens right then (visible, expected) rather than mid-background-poll
/// later (invisible, confusing) - every claim after the first reuses the same persisted
/// `local_steam::free_game_claim` webview profile silently. Also used for the settings tab's
/// "Reauthenticate" action.
#[tauri::command]
pub async fn ensure_free_games_store_session(
    app_handle: AppHandle,
    account: GamesAccount,
) -> AppResult<()> {
    match account {
        GamesAccount::Agent { .. } => Ok(()),
        GamesAccount::Local { steam_id } => {
            local_steam::free_game_claim::ensure_store_session(&app_handle, &steam_id).await
        }
    }
}

/// Signs this account's persisted Steam store session out - a no-op for agent mode (see
/// `ensure_free_games_store_session`'s doc comment). Used by the settings tab's "Sign out" action.
#[tauri::command]
pub async fn clear_free_games_store_session(
    app_handle: AppHandle,
    account: GamesAccount,
) -> AppResult<()> {
    match account {
        GamesAccount::Agent { .. } => Ok(()),
        GamesAccount::Local { steam_id } => {
            local_steam::free_game_claim::clear_session(&app_handle, &steam_id).await
        }
    }
}
