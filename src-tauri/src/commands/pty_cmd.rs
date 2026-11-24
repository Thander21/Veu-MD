use crate::state::{AppState, TerminalSession};
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};

fn resolve_default_shell() -> String {
    if cfg!(windows) {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            let mut check = std::process::Command::new("where.exe");
            check.arg("pwsh.exe");
            check.creation_flags(0x08000000);
            if let Ok(out) = check.output() {
                if out.status.success() {
                    if let Ok(text) = String::from_utf8(out.stdout) {
                        if let Some(first) = text.lines().next() {
                            let trimmed = first.trim();
                            if !trimmed.is_empty() && Path::new(trimmed).exists() {
                                return trimmed.to_string();
                            }
                        }
                    }
                }
            }
        }
        "powershell.exe".to_string()
    } else {
        std::env::var("SHELL").unwrap_or_else(|_| "bash".to_string())
    }
}

fn is_powershell_binary(shell_path: &str) -> bool {
    let lower = Path::new(shell_path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(shell_path)
        .to_ascii_lowercase();
    lower == "powershell.exe" || lower == "pwsh.exe" || lower == "powershell" || lower == "pwsh"
}

fn build_pty_env_pairs() -> [(&'static str, &'static str); 6] {
    [
        ("TERM", "xterm-256color"),
        ("COLORTERM", "truecolor"),
        ("FORCE_COLOR", "1"),
        ("CLICOLOR", "1"),
        ("LANG", "en_US.UTF-8"),
        ("PYTHONIOENCODING", "utf-8"),
    ]
}

fn build_shell_args(shell_path: &str) -> Vec<&'static str> {
    if cfg!(windows) && is_powershell_binary(shell_path) {
        vec![
            "-NoLogo",
            "-NoExit",
            "-Command",
            "[Console]::InputEncoding = [Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
        ]
    } else {
        Vec::new()
    }
}

#[tauri::command]
pub fn spawn_terminal(
    app: AppHandle,
    state: State<'_, AppState>,
    term_id: String,
    cwd: Option<String>,
    shell: Option<String>,
    cols: Option<u16>,
    rows: Option<u16>,
) -> Result<(), String> {
    let pty_system = native_pty_system();
    let size = PtySize {
        rows: rows.unwrap_or(24),
        cols: cols.unwrap_or(80),
        pixel_width: 0,
        pixel_height: 0,
    };

    let pair = pty_system.openpty(size).map_err(|e| e.to_string())?;

    let chosen_shell = shell.unwrap_or_else(resolve_default_shell);
    let mut cmd = CommandBuilder::new(&chosen_shell);

    for arg in build_shell_args(&chosen_shell) {
        cmd.arg(arg);
    }

    for (key, val) in build_pty_env_pairs() {
        cmd.env(key, val);
    }

    if let Some(dir) = cwd {
        if Path::new(&dir).exists() {
            cmd.cwd(PathBuf::from(dir));
        }
    }

    let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
    drop(pair.slave);

    let child_arc = Arc::new(Mutex::new(child));
    let child_for_thread = Arc::clone(&child_arc);

    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
    let writer_arc = Arc::new(Mutex::new(writer));

    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;

    let event_id = format!("term-output-{}", term_id);
    let exit_event_id = format!("term-exit-{}", term_id);
    let app_handle = app.clone();
    let terminals_state = Arc::clone(&state.terminals);
    let term_id_clone = term_id.clone();

    // Thread para leitura contínua do PTY e emissão assíncrona para a interface
    std::thread::spawn(move || {
        let mut buffer = [0u8; 4096];
        loop {
            match reader.read(&mut buffer) {
                Ok(0) => break, // EOF
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buffer[..n]).to_string();
                    let _ = app_handle.emit(&event_id, data);
                }
                Err(_) => break,
            }
        }
        let exit_code = if let Ok(mut c) = child_for_thread.lock() {
            c.wait().map(|s| s.exit_code()).unwrap_or(0)
        } else {
            0
        };

        // Remove a sessão encerrada do mapa global de terminais
        if let Ok(mut map) = terminals_state.lock() {
            map.remove(&term_id_clone);
        }

        let _ = app_handle.emit(&exit_event_id, exit_code);
    });

    let mut map = state.terminals.lock().map_err(|e| e.to_string())?;
    map.insert(
        term_id,
        TerminalSession {
            writer: writer_arc,
            master: pair.master,
            child: child_arc,
        },
    );

    Ok(())
}

#[tauri::command]
pub fn write_terminal(
    state: State<'_, AppState>,
    term_id: String,
    data: String,
) -> Result<(), String> {
    let writer_arc = {
        let map = state.terminals.lock().map_err(|e| e.to_string())?;
        map.get(&term_id).map(|s| Arc::clone(&s.writer))
    };

    if let Some(writer_lock) = writer_arc {
        let mut writer = writer_lock.lock().map_err(|e| e.to_string())?;
        writer.write_all(data.as_bytes()).map_err(|e| e.to_string())?;
        writer.flush().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn resize_terminal(
    state: State<'_, AppState>,
    term_id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let mut map = state.terminals.lock().map_err(|e| e.to_string())?;
    if let Some(session) = map.get_mut(&term_id) {
        let _ = session.master.resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        });
    }
    Ok(())
}

#[tauri::command]
pub fn kill_terminal(state: State<'_, AppState>, term_id: String) -> Result<(), String> {
    let mut map = state.terminals.lock().map_err(|e| e.to_string())?;
    if let Some(session) = map.remove(&term_id) {
        if let Ok(mut child) = session.child.lock() {
            let _ = child.kill();
        }
    }
    Ok(())
}

#[tauri::command]
pub fn open_external_terminal(
    cwd: Option<String>,
    command: Option<String>,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        let work_dir = cwd.unwrap_or_else(|| ".".to_string());
        let cmd_to_run = command.unwrap_or_default();

        // Tenta abrir via Windows Terminal (wt.exe) se disponível
        let mut wt = std::process::Command::new("wt.exe");
        wt.arg("-d").arg(&work_dir);
        if !cmd_to_run.is_empty() {
            wt.arg("powershell.exe")
                .arg("-NoExit")
                .arg("-Command")
                .arg(&cmd_to_run);
        }
        if wt.spawn().is_err() {
            // Fallback para PowerShell tradicional em nova janela visível
            let mut ps = std::process::Command::new("powershell.exe");
            ps.arg("-NoExit");
            if !cmd_to_run.is_empty() {
                ps.arg("-Command").arg(format!(
                    "Set-Location '{}'; {}",
                    work_dir.replace('\'', "''"),
                    cmd_to_run
                ));
            } else {
                ps.arg("-Command").arg(format!("Set-Location '{}'", work_dir.replace('\'', "''")));
            }
            ps.spawn()
                .map_err(|e| format!("Falha ao abrir PowerShell externo: {}", e))?;
        }
    }

    #[cfg(not(windows))]
    {
        let work_dir = cwd.unwrap_or_else(|| ".".to_string());
        let _ = std::process::Command::new("x-terminal-emulator")
            .current_dir(work_dir)
            .spawn();
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pty_env_truecolor_and_utf8() {
        let pairs = build_pty_env_pairs();
        assert!(pairs.contains(&("TERM", "xterm-256color")));
        assert!(pairs.contains(&("COLORTERM", "truecolor")));
        assert!(pairs.contains(&("FORCE_COLOR", "1")));
        assert!(pairs.contains(&("CLICOLOR", "1")));
        assert!(pairs.contains(&("LANG", "en_US.UTF-8")));
        assert!(is_powershell_binary("powershell.exe"));
        assert!(is_powershell_binary("C:\\Program Files\\PowerShell\\7\\pwsh.exe"));
        assert!(!is_powershell_binary("bash"));
        assert!(!resolve_default_shell().is_empty());
        let ps_args = build_shell_args("pwsh.exe");
        assert!(ps_args.contains(&"-NoLogo"));
        assert!(ps_args.iter().any(|a| a.contains("UTF8")));
        assert!(build_shell_args("bash").is_empty());
    }
}
