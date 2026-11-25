use crate::state::AppState;
use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

pub const WATCHER_DEBOUNCE_MS: u64 = 250;
pub const WATCHER_SELF_WRITE_SUPPRESS_MS: u64 = 600;

pub fn should_emit_watcher_event(
    last_self_write: Option<Instant>,
    last_emit: Option<Instant>,
    now: Instant,
    suppress_ms: u64,
    debounce_ms: u64,
) -> bool {
    if let Some(written_at) = last_self_write {
        if now.saturating_duration_since(written_at) < Duration::from_millis(suppress_ms) {
            return false;
        }
    }
    if let Some(emitted_at) = last_emit {
        if now.saturating_duration_since(emitted_at) < Duration::from_millis(debounce_ms) {
            return false;
        }
    }
    true
}

#[tauri::command]
pub fn watch_file(app: AppHandle, state: State<'_, AppState>, path: String) -> Result<(), String> {
    let mut watcher_guard = state.file_watcher.lock().map_err(|e| e.to_string())?;
    watcher_guard.watcher = None;
    watcher_guard.current_path = Some(path.clone());
    let self_write_ref = Arc::clone(&watcher_guard.last_self_write);

    let target_path = PathBuf::from(&path);
    if !target_path.exists() {
        return Ok(());
    }

    let watched_path = path.clone();
    let app_handle = app.clone();
    let last_emit_at: Arc<Mutex<Option<Instant>>> = Arc::new(Mutex::new(None));

    let mut watcher = RecommendedWatcher::new(
        move |res: Result<Event, notify::Error>| {
            if let Ok(event) = res {
                match event.kind {
                    EventKind::Modify(_) | EventKind::Create(_) => {
                        let now = Instant::now();
                        let self_write_time = self_write_ref
                            .lock()
                            .ok()
                            .and_then(|g| {
                                g.as_ref().and_then(|(p, t)| {
                                    if std::path::Path::new(p) == std::path::Path::new(&watched_path) {
                                        Some(*t)
                                    } else {
                                        None
                                    }
                                })
                            });
                        let mut emit_guard = match last_emit_at.lock() {
                            Ok(g) => g,
                            Err(_) => return,
                        };
                        if should_emit_watcher_event(
                            self_write_time,
                            *emit_guard,
                            now,
                            WATCHER_SELF_WRITE_SUPPRESS_MS,
                            WATCHER_DEBOUNCE_MS,
                        ) {
                            *emit_guard = Some(now);
                            let _ = app_handle.emit("file-changed-externally", watched_path.clone());
                        }
                    }
                    _ => {}
                }
            }
        },
        Config::default(),
    ).map_err(|e| e.to_string())?;

    watcher
        .watch(&target_path, RecursiveMode::NonRecursive)
        .map_err(|e| e.to_string())?;

    watcher_guard.watcher = Some(watcher);
    Ok(())
}

#[tauri::command]
pub fn unwatch_file(state: State<'_, AppState>) -> Result<(), String> {
    let mut watcher_guard = state.file_watcher.lock().map_err(|e| e.to_string())?;
    watcher_guard.watcher = None;
    watcher_guard.current_path = None;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_watcher_debounce_and_self_write_suppression() {
        let base = Instant::now();
        // Suprime dentro da janela de 600ms após self-write
        assert!(!should_emit_watcher_event(
            Some(base),
            None,
            base + Duration::from_millis(200),
            600,
            250
        ));
        // Suprime burst dentro da janela de 250ms após último emit
        assert!(!should_emit_watcher_event(
            None,
            Some(base),
            base + Duration::from_millis(100),
            600,
            250
        ));
        // Permite após ambas as janelas expirarem
        assert!(should_emit_watcher_event(
            Some(base),
            Some(base + Duration::from_millis(700)),
            base + Duration::from_millis(1000),
            600,
            250
        ));
    }
}
