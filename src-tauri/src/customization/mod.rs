//! Custom-background image storage. Deliberately *not* stored as a base64 blob inside
//! `settings.json` (as `main` does - confirmed by reading `main`'s `handleBackgroundChange.ts`) -
//! that bloats every settings read/write with however large the picked image is. Instead the file
//! itself is copied into its own directory under the app data dir, and `settings.json` only ever
//! stores the filename (`Settings::custom_background`) via `settings::set_custom_background`.

use std::path::{Path, PathBuf};

use base64::Engine;
use tauri::AppHandle;

use crate::error::{AppError, AppResult};
use crate::settings::commands::{build_response, SettingsResponse};
use crate::settings::{self, Settings};

const CUSTOMIZATION_DIR_NAME: &str = "customization";
const BACKGROUND_FILE_STEM: &str = "background";

/// Big enough for a 4K wallpaper, small enough that loading it as a `data:` URL on every start
/// stays quick.
const MAX_BACKGROUND_BYTES: u64 = 15 * 1024 * 1024;

/// The formats the webview can show, recognised by their first bytes rather than the file's
/// extension, so a renamed file of another kind is refused instead of saved.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ImageFormat {
    Png,
    Jpeg,
    Webp,
    Gif,
}

impl ImageFormat {
    fn sniff(bytes: &[u8]) -> Option<Self> {
        if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
            Some(Self::Png)
        } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
            Some(Self::Jpeg)
        } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
            Some(Self::Webp)
        } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
            Some(Self::Gif)
        } else {
            None
        }
    }

    fn extension(self) -> &'static str {
        match self {
            Self::Png => "png",
            Self::Jpeg => "jpg",
            Self::Webp => "webp",
            Self::Gif => "gif",
        }
    }

    fn mime(self) -> &'static str {
        match self {
            Self::Png => "image/png",
            Self::Jpeg => "image/jpeg",
            Self::Webp => "image/webp",
            Self::Gif => "image/gif",
        }
    }
}

fn data_url(format: ImageFormat, bytes: &[u8]) -> String {
    format!(
        "data:{};base64,{}",
        format.mime(),
        base64::engine::general_purpose::STANDARD.encode(bytes)
    )
}

/// Reads and checks a picked image: it must exist, fit under `MAX_BACKGROUND_BYTES` and be one of
/// the supported formats by content.
fn read_image(path: &Path) -> AppResult<(ImageFormat, Vec<u8>)> {
    let metadata = std::fs::metadata(path).map_err(|e| {
        AppError::CustomBackgroundInvalid(format!("cannot read {}: {e}", path.display()))
    })?;
    if !metadata.is_file() {
        return Err(AppError::CustomBackgroundInvalid("not a file".to_string()));
    }
    if metadata.len() > MAX_BACKGROUND_BYTES {
        return Err(AppError::CustomBackgroundInvalid(format!(
            "{} bytes is over the {MAX_BACKGROUND_BYTES}-byte limit",
            metadata.len()
        )));
    }
    let bytes = std::fs::read(path).map_err(|e| {
        AppError::CustomBackgroundIo(format!("failed to read {}: {e}", path.display()))
    })?;
    let format = ImageFormat::sniff(&bytes).ok_or_else(|| {
        AppError::CustomBackgroundInvalid("not a PNG, JPEG, WebP or GIF image".to_string())
    })?;
    Ok((format, bytes))
}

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

/// Copies a picked image into the customization dir as `background.<ext>` (replacing any
/// previous one) and records its filename. Returns the saved settings plus the image as a
/// `data:` URL, so the frontend can show it without a second round trip.
pub fn set_background(app_handle: &AppHandle, source: &Path) -> AppResult<(Settings, String)> {
    let (format, bytes) = read_image(source)?;
    let dir = customization_dir(app_handle)?;
    std::fs::create_dir_all(&dir).map_err(|e| {
        AppError::CustomBackgroundIo(format!("failed to create {}: {e}", dir.display()))
    })?;
    remove_existing_background(&dir)?;
    let filename = format!("{BACKGROUND_FILE_STEM}.{}", format.extension());
    let target = dir.join(&filename);
    std::fs::write(&target, &bytes).map_err(|e| {
        AppError::CustomBackgroundIo(format!("failed to write {}: {e}", target.display()))
    })?;
    let settings = settings::set_custom_background(app_handle, Some(filename))
        .map_err(AppError::SettingsIo)?;
    tracing::info!(bytes = bytes.len(), "customization: background image set");
    Ok((settings, data_url(format, &bytes)))
}

/// The saved background as a `data:` URL, or `None` when none is set. A filename that no longer
/// points at a readable image (cleared cache, file removed by hand) also yields `None` rather
/// than an error, so a missing picture never breaks the dashboard.
pub fn load_background(app_handle: &AppHandle) -> AppResult<Option<String>> {
    let settings = settings::load(app_handle).map_err(AppError::SettingsIo)?;
    let Some(filename) = settings.custom_background else {
        return Ok(None);
    };
    // Only ever a bare `background.<ext>` written above - refuse anything with a path in it.
    if Path::new(&filename).file_name().and_then(|n| n.to_str()) != Some(filename.as_str()) {
        return Ok(None);
    }
    let path = customization_dir(app_handle)?.join(&filename);
    match read_image(&path) {
        Ok((format, bytes)) => Ok(Some(data_url(format, &bytes))),
        Err(e) => {
            tracing::warn!(error = %e, "customization: saved background image is unusable");
            Ok(None)
        }
    }
}

/// Response of `set_custom_background`: the settings echo every settings command returns, plus
/// the new image ready to display.
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SetBackgroundResponse {
    pub settings: SettingsResponse,
    pub data_url: String,
}

/// Reads a picked image without saving it, for the settings preview. Same checks as saving, so an
/// image that previews fine is one `set_custom_background` will accept.
#[tauri::command]
pub fn preview_custom_background(path: PathBuf) -> AppResult<String> {
    let (format, bytes) = read_image(&path)?;
    Ok(data_url(format, &bytes))
}

#[tauri::command]
pub fn get_custom_background(app_handle: AppHandle) -> AppResult<Option<String>> {
    load_background(&app_handle)
}

/// `path` comes from the file picker the user just used (`@tauri-apps/plugin-dialog`'s `open`).
#[tauri::command]
pub fn set_custom_background(
    app_handle: AppHandle,
    path: PathBuf,
) -> AppResult<SetBackgroundResponse> {
    let (settings, data_url) = set_background(&app_handle, &path)?;
    Ok(SetBackgroundResponse {
        settings: build_response(settings),
        data_url,
    })
}

#[tauri::command]
pub fn clear_custom_background(app_handle: AppHandle) -> AppResult<SettingsResponse> {
    clear_background(&app_handle).map(build_response)
}

#[cfg(test)]
mod tests {
    use super::ImageFormat;

    #[test]
    fn recognises_images_by_content() {
        assert_eq!(
            ImageFormat::sniff(b"\x89PNG\r\n\x1a\nrest"),
            Some(ImageFormat::Png)
        );
        assert_eq!(
            ImageFormat::sniff(&[0xFF, 0xD8, 0xFF, 0xE0]),
            Some(ImageFormat::Jpeg)
        );
        assert_eq!(
            ImageFormat::sniff(b"RIFF\0\0\0\0WEBPVP8 "),
            Some(ImageFormat::Webp)
        );
        assert_eq!(ImageFormat::sniff(b"GIF89a.."), Some(ImageFormat::Gif));
    }

    #[test]
    fn refuses_other_files() {
        assert_eq!(ImageFormat::sniff(b"<svg xmlns="), None);
        assert_eq!(ImageFormat::sniff(b"MZ\x90\0"), None);
        assert_eq!(ImageFormat::sniff(b""), None);
    }
}
