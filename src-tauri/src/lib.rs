mod agents;

use tauri::{Manager, RunEvent};

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .manage(agents::Agents::default())
        .invoke_handler(tauri::generate_handler![
            agents::agent_start,
            agents::agent_send,
            agents::agent_stop,
            agents::agent_reset,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Moonly Idle")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                app.state::<agents::Agents>().stop_all();
            }
        });
}
