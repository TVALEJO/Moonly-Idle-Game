//! Per-account history of free-game claims - what was claimed, when, whether Moonly did it on its
//! own (auto-redeem) or the user clicked Claim, and how it ended. Kept next to the account's other
//! per-SteamID64 files, newest first, capped at [`MAX_ENTRIES`] so it never grows without bound.
//!
//! "Already owned" outcomes are not recorded: nothing changed on the account, and auto-redeem
//! would otherwise log the same owned game on every poll.

use std::fs;
use std::path::PathBuf;
use std::sync::LazyLock;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tokio::sync::Mutex;

use crate::error::{AppError, AppResult};
use crate::fs_utils::atomic_write_json;
use crate::platform;

use super::FreeGameClaimOutcome;

const HISTORY_FILE_NAME: &str = "free_games_history.json";

/// Plenty for years of weekly giveaways; older entries drop off the end.
pub const MAX_ENTRIES: usize = 200;

static WRITE_LOCK: LazyLock<Mutex<()>> = LazyLock::new(|| Mutex::new(()));

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HistoryStatus {
    Claimed,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub app_id: u32,
    pub name: String,
    pub claimed_at_ms: u64,
    pub status: HistoryStatus,
    /// Why a failed claim failed (Steam's message or an error code). `None` when claimed.
    pub reason: Option<String>,
    /// `true` when auto-redeem claimed it, `false` for a manual Claim click.
    pub automatic: bool,
}

fn history_path(app_handle: &AppHandle, steam_id: &str) -> AppResult<PathBuf> {
    Ok(platform::cache_dir(app_handle)?
        .join(steam_id)
        .join(HISTORY_FILE_NAME))
}

fn read_unlocked(app_handle: &AppHandle, steam_id: &str) -> AppResult<Vec<HistoryEntry>> {
    let path = history_path(app_handle, steam_id)?;
    if !path.exists() {
        return Ok(Vec::new());
    }
    let contents =
        fs::read_to_string(&path).map_err(|e| AppError::FreeGamesSettingsIo(e.to_string()))?;
    match serde_json::from_str(&contents) {
        Ok(entries) => Ok(entries),
        Err(e) => {
            // A damaged history is not worth blocking claims over - start a fresh one.
            tracing::warn!(steam_id, error = %e, "free games: history file unreadable, starting over");
            Ok(Vec::new())
        }
    }
}

fn write_unlocked(
    app_handle: &AppHandle,
    steam_id: &str,
    entries: &[HistoryEntry],
) -> AppResult<()> {
    let path = history_path(app_handle, steam_id)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| AppError::FreeGamesSettingsIo(e.to_string()))?;
    }
    atomic_write_json(&path, &entries).map_err(|e| AppError::FreeGamesSettingsIo(e.to_string()))
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Turns a claim result into a history entry, or `None` for outcomes that aren't recorded.
pub fn entry_for(
    app_id: u32,
    name: String,
    automatic: bool,
    result: &AppResult<FreeGameClaimOutcome>,
) -> Option<HistoryEntry> {
    let (status, reason) = match result {
        Ok(FreeGameClaimOutcome::Granted) => (HistoryStatus::Claimed, None),
        Ok(FreeGameClaimOutcome::AlreadyOwned) => return None,
        Ok(FreeGameClaimOutcome::Failed { reason }) => {
            (HistoryStatus::Failed, Some(reason.clone()))
        }
        Err(e) => (HistoryStatus::Failed, Some(e.code())),
    };
    Some(HistoryEntry {
        app_id,
        name,
        claimed_at_ms: now_ms(),
        status,
        reason,
        automatic,
    })
}

/// Adds an entry at the top. An earlier entry for the same game is replaced, so retrying a failed
/// claim leaves one line with the latest result rather than a pile of attempts.
fn push(entries: &mut Vec<HistoryEntry>, entry: HistoryEntry) {
    entries.retain(|existing| existing.app_id != entry.app_id);
    entries.insert(0, entry);
    entries.truncate(MAX_ENTRIES);
}

pub async fn record(app_handle: &AppHandle, steam_id: &str, entry: HistoryEntry) -> AppResult<()> {
    let _guard = WRITE_LOCK.lock().await;
    let mut entries = read_unlocked(app_handle, steam_id)?;
    push(&mut entries, entry);
    write_unlocked(app_handle, steam_id, &entries)
}

/// A claim first reported as failed that Steam later confirmed (see
/// `FREE_GAME_CLAIM_CORRECTED_EVENT`) - flips its entry to claimed.
pub async fn mark_claimed(app_handle: &AppHandle, steam_id: &str, app_id: u32) -> AppResult<()> {
    let _guard = WRITE_LOCK.lock().await;
    let mut entries = read_unlocked(app_handle, steam_id)?;
    if let Some(entry) = entries.iter_mut().find(|entry| entry.app_id == app_id) {
        entry.status = HistoryStatus::Claimed;
        entry.reason = None;
        write_unlocked(app_handle, steam_id, &entries)?;
    }
    Ok(())
}

pub async fn get(app_handle: &AppHandle, steam_id: &str) -> AppResult<Vec<HistoryEntry>> {
    let _guard = WRITE_LOCK.lock().await;
    read_unlocked(app_handle, steam_id)
}

pub async fn clear(app_handle: &AppHandle, steam_id: &str) -> AppResult<()> {
    let _guard = WRITE_LOCK.lock().await;
    write_unlocked(app_handle, steam_id, &[])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(app_id: u32, status: HistoryStatus) -> HistoryEntry {
        HistoryEntry {
            app_id,
            name: format!("Game {app_id}"),
            claimed_at_ms: 1,
            status,
            reason: None,
            automatic: true,
        }
    }

    #[test]
    fn newest_first_and_one_line_per_game() {
        let mut entries = vec![
            entry(1, HistoryStatus::Failed),
            entry(2, HistoryStatus::Claimed),
        ];
        push(&mut entries, entry(1, HistoryStatus::Claimed));
        let ids: Vec<u32> = entries.iter().map(|e| e.app_id).collect();
        assert_eq!(ids, vec![1, 2]);
        assert_eq!(entries[0].status, HistoryStatus::Claimed);
    }

    #[test]
    fn capped_at_max_entries() {
        let mut entries = Vec::new();
        for app_id in 0..(MAX_ENTRIES as u32 + 5) {
            push(&mut entries, entry(app_id, HistoryStatus::Claimed));
        }
        assert_eq!(entries.len(), MAX_ENTRIES);
        assert_eq!(entries[0].app_id, MAX_ENTRIES as u32 + 4);
    }

    #[test]
    fn already_owned_is_not_recorded() {
        let result = Ok(FreeGameClaimOutcome::AlreadyOwned);
        assert!(entry_for(7, "Seven".into(), true, &result).is_none());
        let failed = Ok(FreeGameClaimOutcome::Failed {
            reason: "nope".into(),
        });
        let recorded = entry_for(7, "Seven".into(), false, &failed).unwrap();
        assert_eq!(recorded.status, HistoryStatus::Failed);
        assert_eq!(recorded.reason.as_deref(), Some("nope"));
        assert!(!recorded.automatic);
    }
}
