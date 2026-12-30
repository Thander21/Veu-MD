use crate::state::{AppState, TerminalSession};
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::{AppHandle, Emitter, State};

static DEFAULT_SHELL: OnceLock<String> = OnceLock::new();

fn resolve_default_shell() -> String {
    DEFAULT_SHELL
        .get_or_init(resolve_default_shell_uncached)
        .clone()
}

fn resolve_default_shell_uncached() -> String {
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

/// Faz o PowerShell avisar em que estado está, com marcadores `OSC 133` que levam o id da sessão:
/// `H` quando os ganchos existem, `A` com a contagem de jobs a cada prompt e `C` a cada comando.
/// Preserva o `$?` que o prompt do usuário lê. Sem PSReadLine não há `H`, e a interface trata o
/// shell como nunca confirmado.
const POWERSHELL_SETUP: &str = "\
[Console]::InputEncoding = [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$global:__veu = @{ Id = $env:VEU_TERM_ID; Prompt = $function:prompt; ReadLine = $function:PSConsoleHostReadLine }
$env:VEU_TERM_ID = $null
function global:prompt {
$failed = !$?
$jobs = @(Get-Job | Where-Object { 'Completed', 'Failed', 'Stopped' -notcontains $_.State }).Count
$mark = [char]27 + ']133;A;' + $global:__veu.Id + ';' + $jobs + [char]7
if ($failed) { Write-Error -Message 'x' -ErrorAction Ignore }
$text = (& $global:__veu.Prompt) -join ''
if (!$text) { $text = 'PS>' }
$mark + $text
}
if ($global:__veu.ReadLine) {
function global:PSConsoleHostReadLine {
$line = & $global:__veu.ReadLine
[Console]::Write([char]27 + ']133;C;' + $global:__veu.Id + [char]7)
$line
}
[Console]::Write([char]27 + ']133;H;' + $global:__veu.Id + [char]7)
}";

fn build_shell_args(shell_path: &str) -> Vec<&'static str> {
    if cfg!(windows) && is_powershell_binary(shell_path) {
        vec![
            "-NoLogo",
            "-NoExit",
            "-Command",
            POWERSHELL_SETUP,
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
    cmd.env("VEU_TERM_ID", &term_id);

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

/// Procura um processo iniciado por `pid`. `None` quando o sistema não informa.
#[cfg(windows)]
fn has_child_process(pid: u32) -> Option<bool> {
    #[repr(C)]
    struct ProcessEntry32W {
        size: u32,
        usage: u32,
        process_id: u32,
        default_heap_id: usize,
        module_id: u32,
        threads: u32,
        parent_process_id: u32,
        priority_base: i32,
        flags: u32,
        exe_file: [u16; 260],
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn CreateToolhelp32Snapshot(flags: u32, process_id: u32) -> isize;
        fn Process32FirstW(snapshot: isize, entry: *mut ProcessEntry32W) -> i32;
        fn Process32NextW(snapshot: isize, entry: *mut ProcessEntry32W) -> i32;
        fn CloseHandle(handle: isize) -> i32;
    }
    const TH32CS_SNAPPROCESS: u32 = 0x2;
    const INVALID_HANDLE_VALUE: isize = -1;

    // SAFETY: `ProcessEntry32W` tem o layout de PROCESSENTRY32W, `size` está preenchido antes da
    // primeira leitura e o snapshot é fechado uma única vez.
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snapshot == INVALID_HANDLE_VALUE {
            return None;
        }
        let mut entry: ProcessEntry32W = std::mem::zeroed();
        entry.size = std::mem::size_of::<ProcessEntry32W>() as u32;
        let listed = Process32FirstW(snapshot, &mut entry) != 0;
        let mut found = false;
        if listed {
            loop {
                found = entry.parent_process_id == pid;
                if found || Process32NextW(snapshot, &mut entry) == 0 {
                    break;
                }
            }
        }
        CloseHandle(snapshot);
        listed.then_some(found)
    }
}

#[cfg(not(windows))]
fn has_child_process(_pid: u32) -> Option<bool> {
    None
}

/// Informa se o shell iniciou processos que ainda existem. Na dúvida responde `true`, para a
/// interface não encerrar a sessão.
#[tauri::command(async)]
pub fn terminal_has_children(state: State<'_, AppState>, term_id: String) -> bool {
    let pid = state.terminals.lock().ok().and_then(|map| {
        let child = map.get(&term_id)?.child.try_lock().ok()?;
        child.process_id()
    });
    pid.and_then(has_child_process).unwrap_or(true)
}

#[tauri::command]
pub fn kill_terminal(state: State<'_, AppState>, term_id: String) -> Result<(), String> {
    let session = {
        let mut map = state.terminals.lock().map_err(|e| e.to_string())?;
        map.remove(&term_id)
    };
    if let Some(session) = session {
        // Never block: if the reader thread holds the child in its post-EOF
        // wait, the child is already exiting and the kill is redundant.
        if let Ok(mut child) = session.child.try_lock() {
            let _ = child.kill();
        }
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

    /// Roda o script do Veu entre `before` e `after`, sem perfil, e devolve a saída com ESC e BEL legíveis.
    #[cfg(windows)]
    fn run_powershell_setup(before: &str, after: &str) -> String {
        let script = format!("{before}\n{POWERSHELL_SETUP}\n{after}");
        let out = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-NoLogo", "-Command", &script])
            .env("VEU_TERM_ID", "t1")
            .output()
            .unwrap();
        assert!(out.stderr.is_empty(), "{}", String::from_utf8_lossy(&out.stderr));
        String::from_utf8_lossy(&out.stdout)
            .replace('\u{1b}', "<")
            .replace('\u{7}', ">")
    }

    #[cfg(windows)]
    #[test]
    fn term_01_powershell_reports_prompt_and_command_and_keeps_last_status() {
        let user_shell = "function prompt { \"[$?/$LASTEXITCODE]\" }\n\
                          function PSConsoleHostReadLine { \"line:$?\" }";
        let out = run_powershell_setup(user_shell, "cmd /c exit 3\nprompt\ncmd /c exit 4\nPSConsoleHostReadLine");
        assert_eq!(
            out.split_whitespace().collect::<Vec<_>>(),
            [
                "<]133;H;t1><]133;A;t1;0>[False/3]",
                "<]133;C;t1>line:False"
            ]
        );
        println!("TERM-01 o PowerShell avisa prompt e comando, e o prompt do usuário mantém $?");
    }

    #[cfg(windows)]
    #[test]
    fn term_03_prompt_counts_background_jobs() {
        let out = run_powershell_setup(
            "function prompt { 'PS' }",
            "$null = Start-Job { Start-Sleep 60 }\nprompt\nGet-Job | Remove-Job -Force\nprompt",
        );
        assert_eq!(
            out.split_whitespace().collect::<Vec<_>>(),
            ["<]133;A;t1;1>PS", "<]133;A;t1;0>PS"]
        );
        println!("TERM-03 o prompt informa os jobs em segundo plano");
    }

    #[cfg(windows)]
    #[test]
    fn term_03_finds_child_processes() {
        use std::os::windows::process::CommandExt;
        const DETACHED_PROCESS: u32 = 0x8;
        let mut child = std::process::Command::new("ping.exe")
            .args(["-n", "30", "127.0.0.1"])
            .creation_flags(DETACHED_PROCESS)
            .stdout(std::process::Stdio::null())
            .spawn()
            .unwrap();
        let of_parent = has_child_process(std::process::id());
        let of_child = has_child_process(child.id());
        child.kill().unwrap();
        child.wait().unwrap();
        assert_eq!((of_parent, of_child), (Some(true), Some(false)));
        println!("TERM-03 um processo filho é encontrado");
    }

    #[cfg(windows)]
    #[test]
    fn term_04_without_readline_there_is_no_hook_marker() {
        let out = run_powershell_setup("Remove-Item function:PSConsoleHostReadLine -EA Ignore", "'fim'");
        assert_eq!(out.trim(), "fim");
        println!("TERM-04 sem PSReadLine o shell não anuncia os ganchos");
    }
}
