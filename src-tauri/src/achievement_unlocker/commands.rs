use tauri::{AppHandle, State};

use crate::achievements::library_run::LibraryRunRegistry;
use crate::error::{AppError, AppResult};
use crate::games::commands::{resolve_steam_id, GamesAccount};
use crate::local_steam::commands::require_steam_running;
use crate::steam_agent::AgentManager;

use super::{
    cache, order, settings, AchievementUnlockerEntry, AchievementUnlockerManager,
    AchievementUnlockerState,
};
use order::AchievementOrder;
use settings::AchievementUnlockerSettings;

#[tauri::command]
pub async fn get_achievement_unlocker_queue(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Vec<AchievementUnlockerEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    cache::read(&app_handle, &steam_id).await
}

#[tauri::command]
pub async fn add_to_achievement_unlocker_queue(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    game: AchievementUnlockerEntry,
) -> AppResult<Vec<AchievementUnlockerEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    cache::add(&app_handle, &steam_id, game).await
}

#[tauri::command]
pub async fn remove_from_achievement_unlocker_queue(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
) -> AppResult<Vec<AchievementUnlockerEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    cache::remove(&app_handle, &steam_id, app_id).await
}

/// Bulk-replaces the queue order - used after drag-reorder on the queue page. Mirrors
/// `favorites::commands::set_favorites_order`.
#[tauri::command]
pub async fn set_achievement_unlocker_queue_order(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    queue: Vec<AchievementUnlockerEntry>,
) -> AppResult<Vec<AchievementUnlockerEntry>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    cache::set_order(&app_handle, &steam_id, queue).await
}

#[tauri::command]
pub async fn get_achievement_unlocker_settings(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<AchievementUnlockerSettings> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    settings::get(&app_handle, &steam_id).await
}

/// Whole-struct replace - see `settings::set`'s doc comment for why this isn't a dot-path merge.
#[tauri::command]
pub async fn set_achievement_unlocker_settings(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    settings: AchievementUnlockerSettings,
) -> AppResult<AchievementUnlockerSettings> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    super::settings::set(&app_handle, &steam_id, settings).await
}

#[tauri::command]
pub async fn get_achievement_unlocker_max_unlocks(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
) -> AppResult<Option<u32>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    settings::get_max_unlocks(&app_handle, &steam_id, app_id).await
}

/// `max_unlocks: None` clears the per-game override - see `settings::set_max_unlocks`.
#[tauri::command]
pub async fn set_achievement_unlocker_max_unlocks(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
    max_unlocks: Option<u32>,
) -> AppResult<Option<u32>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    settings::set_max_unlocks(&app_handle, &steam_id, app_id, max_unlocks).await
}

/// App IDs with an active `maxUnlocks` override - backs the Game Settings tab's "customized" list
/// indicator.
#[tauri::command]
pub async fn get_achievement_unlocker_customized_app_ids(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
) -> AppResult<Vec<u32>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    settings::customized_app_ids(&app_handle, &steam_id).await
}

/// `None` if `app_id` has never had a custom order saved - see `order::get`.
#[tauri::command]
pub async fn get_achievement_order(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
) -> AppResult<Option<AchievementOrder>> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    order::get(&app_handle, &steam_id, app_id).await
}

/// Whole-replace - see `order::save`'s doc comment for why this isn't a merge.
#[tauri::command]
pub async fn save_achievement_order(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    account: GamesAccount,
    app_id: u32,
    order: AchievementOrder,
) -> AppResult<AchievementOrder> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    super::order::save(&app_handle, &steam_id, app_id, order).await
}

/// Starts an unlock automation session for `account`: repeats scan-then-unlock passes over the
/// queue until it's empty, per `manager.rs`'s doc comment. Idempotent - calling this while a
/// session is already running for the account just returns its current state. Moonly Idle runs one
/// game at a time; `_max_concurrent_games` is accepted for frontend compatibility and ignored.
#[tauri::command]
pub async fn start_achievement_unlocker(
    app_handle: AppHandle,
    agent_manager: State<'_, AgentManager>,
    unlocker_manager: State<'_, AchievementUnlockerManager>,
    library_runs: State<'_, LibraryRunRegistry>,
    account: GamesAccount,
    _max_concurrent_games: u32,
) -> AppResult<AchievementUnlockerState> {
    if matches!(account, GamesAccount::Local { .. }) {
        require_steam_running()?;
    }

    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    // The Debug tab's library-wide lock/unlock writes the same achievements this would - see
    // `achievements::library_run`'s module doc comment.
    if library_runs.is_running(&steam_id) {
        tracing::warn!(
            steam_id,
            "achievement unlocker: refused to start, a library-wide achievement run is in progress"
        );
        return Err(AppError::LibraryAchievementRunInProgress);
    }
    unlocker_manager
        .start(&app_handle, steam_id, account, 1)
        .await
}

/// Stops `account`'s unlock automation session if one is running - idempotent (a no-op if nothing
/// is tracked).
#[tauri::command]
pub async fn stop_achievement_unlocker(
    agent_manager: State<'_, AgentManager>,
    unlocker_manager: State<'_, AchievementUnlockerManager>,
    account: GamesAccount,
) -> AppResult<()> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    unlocker_manager.stop(&steam_id).await
}

/// The account's current unlock automation state - a default/not-running state if nothing is
/// running.
#[tauri::command]
pub async fn get_achievement_unlocker_state(
    agent_manager: State<'_, AgentManager>,
    unlocker_manager: State<'_, AchievementUnlockerManager>,
    account: GamesAccount,
) -> AppResult<AchievementUnlockerState> {
    let steam_id = resolve_steam_id(&account, &agent_manager).await?;
    Ok(unlocker_manager.state(&steam_id).await)
}
