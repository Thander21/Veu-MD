use crate::state::AppState;
use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::path::PathBuf;
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

/// Silêncio que encerra uma rajada de gravações.
const WATCHER_QUIET: Duration = Duration::from_millis(200);
/// Teto da espera, para um arquivo gravado sem parar também ser mostrado.
const WATCHER_MAX_WAIT: Duration = Duration::from_secs(1);

/// Espera uma rajada terminar e devolve os itens alterados nela, sem repetição.
/// `None` quando o watcher foi solto e não resta nada a avisar.
fn next_burst<T: PartialEq>(rx: &Receiver<T>, quiet: Duration, max_wait: Duration) -> Option<Vec<T>> {
    let mut changed = vec![rx.recv().ok()?];
    let deadline = Instant::now() + max_wait;
    loop {
        let wait = quiet.min(deadline.saturating_duration_since(Instant::now()));
        match rx.recv_timeout(wait) {
            Ok(item) if !changed.contains(&item) => changed.push(item),
            Ok(_) => {}
            Err(RecvTimeoutError::Timeout | RecvTimeoutError::Disconnected) => return Some(changed),
        }
    }
}

/// Observa os arquivos existentes e chama `emit` com o caminho recebido, depois de cada rajada.
fn start_watcher(
    paths: Vec<String>,
    emit: impl Fn(&str) + Send + 'static,
) -> Result<RecommendedWatcher, String> {
    let watched_path_bufs: Vec<PathBuf> = paths.iter().map(PathBuf::from).collect();
    let targets: Vec<PathBuf> = watched_path_bufs.iter().filter(|p| p.exists()).cloned().collect();
    let (tx, rx) = channel::<String>();

    let mut watcher = RecommendedWatcher::new(
        move |res: Result<Event, notify::Error>| {
            let Ok(event) = res else { return };
            if !matches!(event.kind, EventKind::Modify(_) | EventKind::Create(_)) {
                return;
            }
            for (path, path_buf) in paths.iter().zip(&watched_path_bufs) {
                if event.paths.contains(path_buf) {
                    let _ = tx.send(path.clone());
                }
            }
        },
        Config::default(),
    )
    .map_err(|e| e.to_string())?;

    for target in &targets {
        watcher
            .watch(target, RecursiveMode::NonRecursive)
            .map_err(|e| e.to_string())?;
    }

    // Termina sozinha quando o watcher é solto e o canal se fecha
    std::thread::spawn(move || {
        while let Some(changed) = next_burst(&rx, WATCHER_QUIET, WATCHER_MAX_WAIT) {
            for path in &changed {
                emit(path);
            }
        }
    });
    Ok(watcher)
}

#[tauri::command]
pub fn watch_file(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    secondary: Option<String>,
) -> Result<(), String> {
    let mut watcher_guard = state.file_watcher.lock().map_err(|e| e.to_string())?;
    watcher_guard.watcher = None;
    let paths = std::iter::once(path).chain(secondary).collect();
    watcher_guard.watcher = Some(start_watcher(paths, move |changed| {
        let _ = app.emit("file-changed-externally", changed);
    })?);
    Ok(())
}

#[tauri::command]
pub fn unwatch_file(state: State<'_, AppState>) -> Result<(), String> {
    let mut watcher_guard = state.file_watcher.lock().map_err(|e| e.to_string())?;
    watcher_guard.watcher = None;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    #[test]
    fn safe_22_quiet_window_ends_the_burst() {
        println!("SAFE-22 a rajada só termina após o silêncio, ou no teto de espera");
        let (quiet, max_wait) = (Duration::from_millis(60), Duration::from_millis(200));
        let (tx, rx) = channel();
        let sender = std::thread::spawn(move || {
            for i in 0..3 {
                tx.send("a").unwrap();
                if i == 1 {
                    tx.send("b").unwrap();
                }
                std::thread::sleep(Duration::from_millis(20));
            }
            std::thread::sleep(Duration::from_millis(150));
            // Gravação contínua, mais longa que o teto
            for _ in 0..20 {
                tx.send("a").unwrap();
                std::thread::sleep(Duration::from_millis(20));
            }
        });
        assert_eq!(next_burst(&rx, quiet, max_wait), Some(vec!["a", "b"]));
        let started = Instant::now();
        assert_eq!(next_burst(&rx, quiet, max_wait), Some(vec!["a"]));
        assert!(started.elapsed() < Duration::from_millis(500), "o teto deve encerrar a espera");
        sender.join().unwrap();
    }

    #[test]
    fn safe_22_last_write_of_each_file_is_announced() {
        println!("SAFE-22 a última gravação seguida de cada arquivo observado é avisada");
        let dir = std::env::temp_dir().join(format!("veu_md_watch_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let paths: Vec<String> = ["a.md", "b.md"]
            .iter()
            .map(|n| dir.join(n).to_string_lossy().to_string())
            .collect();
        for p in &paths {
            std::fs::write(p, "0").unwrap();
        }
        // Lê o arquivo no momento do aviso, como o app faz
        let seen: Arc<Mutex<Vec<(String, String)>>> = Arc::default();
        let log = Arc::clone(&seen);
        let watcher = start_watcher(paths.clone(), move |p| {
            let text = std::fs::read_to_string(p).unwrap_or_default();
            log.lock().unwrap().push((p.to_string(), text));
        })
        .unwrap();
        for i in 1..=8 {
            for p in &paths {
                std::fs::write(p, i.to_string()).unwrap();
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        std::thread::sleep(Duration::from_millis(900));
        drop(watcher);
        let seen = seen.lock().unwrap();
        for p in &paths {
            let last = seen.iter().rev().find(|(path, _)| path == p).map(|(_, text)| text.as_str());
            assert_eq!(last, Some("8"), "avisos: {:?}", seen);
        }
        let _ = std::fs::remove_dir_all(&dir);
    }
}
