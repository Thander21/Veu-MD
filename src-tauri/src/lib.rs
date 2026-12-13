pub mod commands;
pub mod state;
pub mod utils;

use commands::fs_cmd::*;
use commands::pty_cmd::*;
use commands::watcher_cmd::*;
use state::AppState;
use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                let state = window.state::<AppState>();
                if let Ok(mut map) = state.terminals.lock() {
                    for (_, session) in map.drain() {
                        if let Ok(mut child) = session.child.lock() {
                            let _ = child.kill();
                        }
                    }
                };
            }
        })
        .invoke_handler(tauri::generate_handler![
            read_dir_tree,
            read_text_file,
            read_file_base64,
            write_text_file,
            create_entry,
            rename_entry,
            delete_entry,
            move_entry,
            duplicate_entry,
            reveal_in_explorer,
            get_git_status,
            get_workspace_diff,
            rollback_file_changes,
            save_image_asset,
            search_in_files,
            spawn_terminal,
            write_terminal,
            resize_terminal,
            kill_terminal,
            watch_file,
            unwatch_file
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao iniciar aplicativo Veu MD");
}
