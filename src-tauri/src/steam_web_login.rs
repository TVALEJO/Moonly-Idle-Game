//! Signs a local (CLI-mode) account in to Steam's websites through Steam's own login page, shown
//! in a Moonly window, and reads the resulting session cookie back out.
//!
//! Steamworks.NET (the local-client backend) has no way to hand out a web session, so a real Steam
//! login is the only source of one. Each account gets one persistent, isolated webview profile
//! (`profile_dir`), shared by every Steam site Moonly needs: a single sign-in there covers the
//! store (free games) and Steam Community (card farming, inventory), because Steam's login page
//! hands the new session to all of its domains itself. The page offers both a password and a QR
//! code for the Steam mobile app.
//!
//! Nothing here sends anything anywhere but Steam: the window loads Steam's own pages, and the
//! cookie value read back is handed to the caller, which stores it in the OS credential store.
//! Cookie values are never logged.
//!
//! Lifecycle, per site:
//! - [`ensure_signed_in`]: reuses a still-signed-in profile silently, otherwise shows the login
//!   window and waits for the user (only ever called from a user action).
//! - [`refresh_silently`]: when a saved cookie stops working, reloads the login page hidden so
//!   Steam's own page script renews the session from the profile's long-lived login, with no window.
//! - [`sign_out`]: deletes the session cookies so the next use asks to sign in again.
//! - [`forget_account`]: wipes every Steam cookie in the profile and deletes the profile folder.

use std::path::PathBuf;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow};

use crate::error::{AppError, AppResult};
use crate::platform;

/// One Steam website whose session cookie Moonly reads.
pub struct SteamSite {
    /// Used in window labels and logs.
    pub id: &'static str,
    /// The URL whose cookie jar holds this site's `steamLoginSecure`.
    pub cookie_url: &'static str,
    /// Steam's login page for this site. When the profile is still signed in to Steam, this page
    /// renews the site's session on its own and needs no input.
    pub login_url: &'static str,
    pub window_title: &'static str,
    /// The error a failure on this site is reported as.
    pub error: fn(String) -> AppError,
}

pub const STORE: SteamSite = SteamSite {
    id: "store",
    cookie_url: "https://store.steampowered.com/",
    login_url: "https://store.steampowered.com/login/?redir=&redir_ssl=1",
    window_title: "Steam Store Sign-In",
    error: AppError::StoreLoginFailed,
};

pub const COMMUNITY: SteamSite = SteamSite {
    id: "community",
    cookie_url: "https://steamcommunity.com/",
    login_url: "https://steamcommunity.com/login/home/?goto=",
    window_title: "Steam Sign-In",
    error: AppError::SteamCommunitySessionFailed,
};

/// Every Steam domain whose cookies [`forget_account`] wipes. `login.steampowered.com` holds the
/// long-lived login that renews the others.
const ALL_STEAM_COOKIE_URLS: &[&str] = &[
    "https://login.steampowered.com/",
    "https://store.steampowered.com/",
    "https://steamcommunity.com/",
    "https://help.steampowered.com/",
    "https://checkout.steampowered.com/",
];

const LOGIN_COOKIE: &str = "steamLoginSecure";
/// How long the user has to finish signing in once the window is shown.
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(300);
/// How long a hidden page gets to renew a session on its own before it counts as signed out.
const SILENT_WAIT: Duration = Duration::from_secs(4);
const POLL_INTERVAL: Duration = Duration::from_millis(500);

/// The account's persistent webview profile. The folder name predates Community support (it held
/// only the store session) and is kept so existing sign-ins carry over.
fn profile_dir(app_handle: &AppHandle, steam_id: &str) -> AppResult<PathBuf> {
    Ok(platform::cache_dir(app_handle)?
        .join(steam_id)
        .join("store-webview-data"))
}

/// Whether this account already has a webview profile, i.e. has signed in through Moonly before.
pub fn has_profile(app_handle: &AppHandle, steam_id: &str) -> bool {
    profile_dir(app_handle, steam_id)
        .map(|dir| dir.exists())
        .unwrap_or(false)
}

/// Opens the account's profile at `url` in a hidden window. `purpose` keeps labels unique when two
/// opens overlap.
fn open_hidden(
    app_handle: &AppHandle,
    steam_id: &str,
    site: &SteamSite,
    purpose: &str,
    url: &str,
) -> AppResult<(WebviewWindow, String)> {
    let label = format!("steam-web-{}-{purpose}-{steam_id}", site.id);
    let window = tauri::webview::WebviewWindowBuilder::new(
        app_handle,
        &label,
        WebviewUrl::External(url.parse().map_err(|e| (site.error)(format!("{e}")))?),
    )
    .title(site.window_title)
    .inner_size(800.0, 700.0)
    .visible(false)
    .data_directory(profile_dir(app_handle, steam_id)?)
    .build()
    .map_err(|e| (site.error)(e.to_string()))?;
    Ok((window, label))
}

fn cookies_at(
    window: &WebviewWindow,
    label: &str,
    url: &str,
    error: fn(String) -> AppError,
) -> AppResult<Vec<tauri::webview::Cookie<'static>>> {
    let Some(webview) = window.get_webview(label) else {
        return Ok(Vec::new());
    };
    webview
        .cookies_for_url(url.parse().map_err(|e| error(format!("{e}")))?)
        .map_err(|e| error(e.to_string()))
}

/// The site's current `steamLoginSecure` value, if the profile has one.
fn login_cookie(
    window: &WebviewWindow,
    label: &str,
    site: &SteamSite,
) -> AppResult<Option<String>> {
    Ok(cookies_at(window, label, site.cookie_url, site.error)?
        .into_iter()
        .find(|c| c.name() == LOGIN_COOKIE)
        .map(|c| c.value().to_string()))
}

/// Deletes the site's session cookies, so a following read can't return the value that just
/// stopped working.
fn delete_session_cookies(window: &WebviewWindow, label: &str, site: &SteamSite) -> AppResult<()> {
    let Some(webview) = window.get_webview(label) else {
        return Ok(());
    };
    for cookie in cookies_at(window, label, site.cookie_url, site.error)? {
        if cookie.name() == "sessionid" || cookie.name() == LOGIN_COOKIE {
            webview
                .delete_cookie(cookie.clone())
                .map_err(|e| (site.error)(e.to_string()))?;
        }
    }
    Ok(())
}

/// Polls for the site's login cookie until `deadline`, or until `cancelled` reports the window
/// was closed. `None` if it never showed up.
async fn wait_for_login_cookie(
    window: &WebviewWindow,
    label: &str,
    site: &SteamSite,
    deadline: Duration,
    cancelled: Option<&mut tokio::sync::mpsc::Receiver<()>>,
) -> AppResult<Option<String>> {
    let start = Instant::now();
    let mut cancelled = cancelled;
    loop {
        if let Some(value) = login_cookie(window, label, site)? {
            return Ok(Some(value));
        }
        if let Some(rx) = cancelled.as_deref_mut() {
            if rx.try_recv().is_ok() {
                return Err((site.error)(
                    "the sign-in window was closed before signing in".to_string(),
                ));
            }
        }
        if start.elapsed() >= deadline {
            return Ok(None);
        }
        tokio::time::sleep(POLL_INTERVAL).await;
    }
}

/// Makes sure the account is signed in to `site` and returns its `steamLoginSecure`. Reuses a
/// still-signed-in profile without showing anything; otherwise shows Steam's login page and waits
/// up to 5 minutes for the user. Only call this from something the user just did.
pub async fn ensure_signed_in(
    app_handle: &AppHandle,
    steam_id: &str,
    site: &SteamSite,
) -> AppResult<String> {
    let (window, label) = open_hidden(app_handle, steam_id, site, "signin", site.login_url)?;

    if let Some(value) = wait_for_login_cookie(&window, &label, site, SILENT_WAIT, None).await? {
        tracing::info!(
            steam_id,
            site = site.id,
            "steam web login: reused existing session"
        );
        let _ = window.close();
        return Ok(value);
    }

    window.show().map_err(|e| (site.error)(e.to_string()))?;
    let _ = window.set_focus();

    let (tx, mut rx) = tokio::sync::mpsc::channel(1);
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::CloseRequested { .. } = event {
            let _ = tx.try_send(());
        }
    });

    let result = wait_for_login_cookie(&window, &label, site, SIGN_IN_TIMEOUT, Some(&mut rx)).await;
    let _ = window.close();
    match result? {
        Some(value) => {
            tracing::info!(steam_id, site = site.id, "steam web login: signed in");
            Ok(value)
        }
        None => Err((site.error)(
            "timed out waiting for Steam sign-in".to_string(),
        )),
    }
}

/// Renews the site's session with no window: drops the dead cookies, then reloads Steam's login
/// page hidden so its own script signs the site in again from the profile's long-lived login.
/// `None` when that login is gone too and the user has to sign in again.
pub async fn refresh_silently(
    app_handle: &AppHandle,
    steam_id: &str,
    site: &SteamSite,
) -> AppResult<Option<String>> {
    if !has_profile(app_handle, steam_id) {
        return Ok(None);
    }
    let (window, label) = open_hidden(app_handle, steam_id, site, "refresh", site.cookie_url)?;
    tokio::time::sleep(POLL_INTERVAL).await;
    delete_session_cookies(&window, &label, site)?;
    window
        .navigate(
            site.login_url
                .parse()
                .map_err(|e| (site.error)(format!("{e}")))?,
        )
        .map_err(|e| (site.error)(e.to_string()))?;
    let value = wait_for_login_cookie(&window, &label, site, SILENT_WAIT, None).await;
    let _ = window.close();
    let value = value?;
    tracing::info!(
        steam_id,
        site = site.id,
        renewed = value.is_some(),
        "steam web login: silent refresh"
    );
    Ok(value)
}

/// Signs the profile out of `site` only, keeping the long-lived login: the next
/// [`ensure_signed_in`] may still renew it without asking.
pub async fn sign_out(app_handle: &AppHandle, steam_id: &str, site: &SteamSite) -> AppResult<()> {
    if !has_profile(app_handle, steam_id) {
        return Ok(());
    }
    let (window, label) = open_hidden(app_handle, steam_id, site, "signout", site.cookie_url)?;
    tokio::time::sleep(POLL_INTERVAL).await;
    let result = delete_session_cookies(&window, &label, site);
    let _ = window.close();
    result
}

/// Removes every trace of the account's Steam web sign-in from this PC: deletes every cookie on
/// every Steam domain in its profile (the long-lived login included), then deletes the profile
/// folder. The cookie pass comes first because the folder can't always be deleted while the
/// webview runtime still has it open; a folder left behind holds no sign-in after it.
pub async fn forget_account(app_handle: &AppHandle, steam_id: &str) -> AppResult<()> {
    if !has_profile(app_handle, steam_id) {
        return Ok(());
    }
    let site = &COMMUNITY;
    let (window, label) = open_hidden(app_handle, steam_id, site, "forget", site.cookie_url)?;
    tokio::time::sleep(POLL_INTERVAL).await;
    let result = (|| -> AppResult<()> {
        let Some(webview) = window.get_webview(&label) else {
            return Ok(());
        };
        for url in ALL_STEAM_COOKIE_URLS {
            for cookie in cookies_at(&window, &label, url, site.error)? {
                webview
                    .delete_cookie(cookie.clone())
                    .map_err(|e| (site.error)(e.to_string()))?;
            }
        }
        Ok(())
    })();
    let _ = window.close();
    result?;

    tokio::time::sleep(Duration::from_millis(500)).await;
    if let Ok(dir) = profile_dir(app_handle, steam_id) {
        if let Err(e) = std::fs::remove_dir_all(&dir) {
            tracing::warn!(steam_id, error = %e, "steam web login: profile folder not removed, its cookies were already deleted");
        }
    }
    tracing::info!(steam_id, "steam web login: account forgotten");
    Ok(())
}
