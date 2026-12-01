//! Custom-background image storage. Deliberately *not* stored as a base64 blob inside
//! `settings.json` (as `main` does - confirmed by reading `main`'s `handleBackgroundChange.ts`) -
//! that bloats every settings read/write with however large the picked image is. Instead the file
//! itself is copied into its own directory under the app data dir, and `settings.json` only ever
//! stores the filename (`Settings::custom_background`) via `settings::set_custom_background`.


use std::path::PathBuf;


use crate::error::{AppError, AppResult};
use crate::settings::{self, Settings};

const CUSTOMIZATION_DIR_NAME: &str = "customization";
const BACKGROUND_FILE_STEM: &str = "background";



/// Routed through `platform::cache_dir` (portable-aware) rather than `app_data_dir()` directly -
/// the latter would leave background images behind in `%APPDATA%` for a portable install.
fn customization_dir(app_handle: &tauri::AppHandle) -> AppResult<PathBuf> {
    Ok(crate::platform::cache_dir(app_handle)?.join(CUSTOMIZATION_DIR_NAME))
}

/// Removes any existing `background.*` file in the customization dir, regardless of extension -
/// called before writing a new one (the user's new pick may have a different extension than their
/// last one) and by `clear_background`. Not an error if none exists yet.
fn remove_existing_background(dir: &std::path::Path) -> AppResult<()> {
    if !dir.exists() {
        return Ok(());
    }
    let entries = std::fs::read_dir(dir).map_err(|e| {
        AppError::CustomBackgroundIo(format!("failed to read {}: {e}", dir.display()))
    })?;
    for entry in entries.flatten() {
        let path = entry.path();
        let is_background_file = path
            .file_stem()
            .and_then(|s| s.to_str())
            .is_some_and(|stem| stem == BACKGROUND_FILE_STEM);
        if is_background_file {
            std::fs::remove_file(&path).map_err(|e| {
                AppError::CustomBackgroundIo(format!("failed to remove {}: {e}", path.display()))
            })?;
        }
    }
    Ok(())
}


/// Removes the stored background file (if any) and clears `Settings::custom_background`.
pub fn clear_background(app_handle: &tauri::AppHandle) -> AppResult<Settings> {
    let dir = customization_dir(app_handle)?;
    remove_existing_background(&dir)?;
    let result = settings::set_custom_background(app_handle, None).map_err(AppError::SettingsIo);
    if result.is_ok() {
        tracing::info!("customization: background image cleared");
    }
    result
}


