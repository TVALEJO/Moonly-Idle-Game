//! One SteamKit2 agent process per account ("slot").
//! The UI sends JSON commands; every line the agent prints is emitted as an `agent` event.

use std::{collections::HashMap, sync::Mutex};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};

const SIDECAR: &str = "moonly-agent";

#[derive(Default)]
pub struct Agents(Mutex<HashMap<String, CommandChild>>);

impl Agents {
    pub fn stop_all(&self) {
        if let Ok(mut map) = self.0.lock() {
            for (_, mut child) in map.drain() {
                // A clean shutdown lets the agent sign off from Steam before exiting.
                let _ = child.write(b"{\"cmd\":\"shutdown\"}\n");
                std::thread::sleep(std::time::Duration::from_millis(300));
                let _ = child.kill();
            }
        }
    }
}

#[derive(Clone, Serialize)]
struct AgentEvent {
    slot: String,
    payload: Value,
}

fn emit(app: &AppHandle, slot: &str, payload: Value) {
    let _ = app.emit(
        "agent",
        AgentEvent {
            slot: slot.to_string(),
            payload,
        },
    );
}

fn is_current(app: &AppHandle, slot: &str, pid: u32) -> bool {
    app.state::<Agents>()
        .0
        .lock()
        .map(|map| map.get(slot).is_some_and(|c| c.pid() == pid))
        .unwrap_or(false)
}

#[tauri::command]
pub fn agent_start(app: AppHandle, agents: State<'_, Agents>, slot: String) -> Result<(), String> {
    let mut map = agents.0.lock().map_err(|e| e.to_string())?;
    if map.contains_key(&slot) {
        return Ok(());
    }

    let (mut rx, child) = app
        .shell()
        .sidecar(SIDECAR)
        .map_err(|e| e.to_string())?
        .spawn()
        .map_err(|e| format!("No se pudo iniciar el agente: {e}"))?;
    let pid = child.pid();
    map.insert(slot.clone(), child);

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            // An agent that was replaced (reset, reload) must not speak for the slot any more.
            let current = is_current(&app, &slot, pid);
            match event {
                CommandEvent::Stdout(bytes) if current => {
                    for line in String::from_utf8_lossy(&bytes).lines() {
                        let line = line.trim().trim_start_matches('\u{feff}');
                        if line.is_empty() {
                            continue;
                        }
                        let payload = serde_json::from_str(line)
                            .unwrap_or_else(|_| json!({ "type": "log", "level": "debug", "message": line }));
                        emit(&app, &slot, payload);
                    }
                }
                CommandEvent::Stderr(bytes) if current => {
                    let text = String::from_utf8_lossy(&bytes).trim().to_string();
                    if !text.is_empty() {
                        emit(&app, &slot, json!({ "type": "log", "level": "error", "message": text }));
                    }
                }
                CommandEvent::Terminated(status) => {
                    if current {
                        if let Ok(mut map) = app.state::<Agents>().0.lock() {
                            map.remove(&slot);
                        }
                        emit(&app, &slot, json!({ "type": "exited", "code": status.code }));
                    }
                    break;
                }
                _ => {}
            }
        }
    });

    Ok(())
}

#[tauri::command]
pub fn agent_send(agents: State<'_, Agents>, slot: String, message: Value) -> Result<(), String> {
    let mut map = agents.0.lock().map_err(|e| e.to_string())?;
    let child = map
        .get_mut(&slot)
        .ok_or_else(|| "El agente de esta cuenta no está en marcha".to_string())?;
    let mut line = message.to_string();
    line.push('\n');
    child.write(line.as_bytes()).map_err(|e| e.to_string())
}

/// Called when the UI boots: a reloaded webview must not leave the previous agents running.
#[tauri::command]
pub fn agent_reset(agents: State<'_, Agents>) {
    agents.stop_all();
}

#[tauri::command]
pub fn agent_stop(agents: State<'_, Agents>, slot: String) -> Result<(), String> {
    let mut map = agents.0.lock().map_err(|e| e.to_string())?;
    if let Some(mut child) = map.remove(&slot) {
        let _ = child.write(b"{\"cmd\":\"shutdown\"}\n");
        // The agent exits on its own after signing off; stdin closing also ends it.
        drop(child);
    }
    Ok(())
}
