use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct SpecRefViolation {
    pub file_path: String,
    pub line_number: usize,
    pub symbol: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct DetectedTestRunner {
    pub command: String,
    pub program: String,
    pub args: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct GuardrailVerificationResult {
    pub project_id: String,
    pub overall_status: String,
    pub spec_ref_mode: String,
    pub spec_ref_violations: Vec<SpecRefViolation>,
    pub spec_ref_note: Option<String>,
    pub test_status: String,
    pub test_command: Option<String>,
    pub test_exit_code: Option<i32>,
    pub test_output: String,
    pub duration_ms: u64,
}

const SUPPORTED_CODE_EXTENSIONS: &[&str] = &["rs", "ts", "svelte", "js", "py", "dart"];
const MAX_SCAN_FILE_BYTES: u64 = 512 * 1024;

pub fn is_supported_code_file(file_path: &str) -> bool {
    Path::new(file_path)
        .extension()
        .and_then(|e| e.to_str())
        .map(|ext| {
            let lower = ext.to_ascii_lowercase();
            SUPPORTED_CODE_EXTENSIONS.iter().any(|s| *s == lower)
        })
        .unwrap_or(false)
}

fn extract_public_symbol(trimmed_line: &str, ext: &str) -> Option<String> {
    if trimmed_line.is_empty()
        || trimmed_line.starts_with("//")
        || trimmed_line.starts_with("/*")
        || trimmed_line.starts_with('*')
        || trimmed_line.starts_with('#')
    {
        return None;
    }

    match ext {
        "rs" => {
            for prefix in [
                "pub async fn ",
                "pub unsafe fn ",
                "pub const fn ",
                "pub fn ",
                "pub struct ",
                "pub enum ",
                "pub trait ",
                "pub type ",
            ] {
                if let Some(rest) = trimmed_line.strip_prefix(prefix) {
                    let name = rest
                        .split(|c: char| !c.is_alphanumeric() && c != '_')
                        .next()
                        .unwrap_or("")
                        .trim();
                    if !name.is_empty() {
                        return Some(format!("{}{}", prefix.trim(), if name.is_empty() { "" } else { "" }) + " " + name);
                    }
                }
            }
            None
        }
        "ts" | "js" | "svelte" => {
            for prefix in [
                "export async function ",
                "export function ",
                "export class ",
                "export interface ",
                "export type ",
            ] {
                if let Some(rest) = trimmed_line.strip_prefix(prefix) {
                    let name = rest
                        .split(|c: char| !c.is_alphanumeric() && c != '_')
                        .next()
                        .unwrap_or("")
                        .trim();
                    if !name.is_empty() {
                        return Some(format!("{} {}", prefix.trim(), name));
                    }
                }
            }
            if let Some(rest) = trimmed_line.strip_prefix("export const ") {
                if trimmed_line.contains("=>") || trimmed_line.contains("function") {
                    let name = rest
                        .split(|c: char| !c.is_alphanumeric() && c != '_')
                        .next()
                        .unwrap_or("")
                        .trim();
                    if !name.is_empty() {
                        return Some(format!("export const {}", name));
                    }
                }
            }
            None
        }
        "py" => {
            for prefix in ["async def ", "def ", "class "] {
                if let Some(rest) = trimmed_line.strip_prefix(prefix) {
                    let name = rest
                        .split(|c: char| !c.is_alphanumeric() && c != '_')
                        .next()
                        .unwrap_or("")
                        .trim();
                    if !name.is_empty() && !name.starts_with('_') {
                        return Some(format!("{} {}", prefix.trim(), name));
                    }
                }
            }
            None
        }
        "dart" => {
            if let Some(rest) = trimmed_line.strip_prefix("class ") {
                let name = rest
                    .split(|c: char| !c.is_alphanumeric() && c != '_')
                    .next()
                    .unwrap_or("")
                    .trim();
                if !name.is_empty() && !name.starts_with('_') {
                    return Some(format!("class {}", name));
                }
            }
            None
        }
        _ => None,
    }
}

/// Varredura determinística de anotações `SPEC-REF` sobre linhas adicionadas em um diff unificado.
pub fn scan_spec_ref_in_diff(file_path: &str, diff_text: &str) -> Vec<SpecRefViolation> {
    if !is_supported_code_file(file_path) {
        return Vec::new();
    }

    let ext = Path::new(file_path)
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    let mut violations = Vec::new();
    let mut current_new_line: usize = 0;
    let mut recent_added_lines: Vec<String> = Vec::new();

    for raw_line in diff_text.lines() {
        if raw_line.starts_with("@@") {
            // Ex: @@ -10,4 +12,8 @@
            if let Some(plus_part) = raw_line.split('+').nth(1) {
                let line_str = plus_part
                    .split(|c: char| c == ',' || c == ' ')
                    .next()
                    .unwrap_or("1");
                current_new_line = line_str.parse::<usize>().unwrap_or(1);
            }
            recent_added_lines.clear();
            continue;
        }

        if raw_line.starts_with("+++") || raw_line.starts_with("---") {
            continue;
        }

        if let Some(added) = raw_line.strip_prefix('+') {
            let trimmed = added.trim();
            if let Some(symbol) = extract_public_symbol(trimmed, &ext) {
                let has_inline = added.contains("SPEC-REF");
                let has_preceding = recent_added_lines
                    .iter()
                    .rev()
                    .take(3)
                    .any(|prev| prev.contains("SPEC-REF"));

                if !has_inline && !has_preceding {
                    violations.push(SpecRefViolation {
                        file_path: file_path.to_string(),
                        line_number: current_new_line.max(1),
                        symbol,
                    });
                }
                // Consome o contexto recente para que um SPEC-REF não vaze para o próximo símbolo
                recent_added_lines.clear();
            }
            recent_added_lines.push(added.to_string());
            if recent_added_lines.len() > 4 {
                recent_added_lines.remove(0);
            }
            current_new_line = current_new_line.saturating_add(1);
        } else if !raw_line.starts_with('-') {
            // Context line
            recent_added_lines.push(raw_line.to_string());
            if recent_added_lines.len() > 4 {
                recent_added_lines.remove(0);
            }
            current_new_line = current_new_line.saturating_add(1);
        }
    }

    violations
}

pub fn resolve_overall_status(
    has_locked_task: bool,
    spec_ref_violations: &[SpecRefViolation],
    test_status: &str,
) -> (String, String) {
    let spec_ref_mode = if has_locked_task {
        "enforced".to_string()
    } else {
        "advisory".to_string()
    };

    let spec_failed = has_locked_task && !spec_ref_violations.is_empty();
    let test_failed = matches!(test_status, "failed" | "timeout");

    let overall = if spec_failed || test_failed {
        "failed".to_string()
    } else {
        "passed".to_string()
    };

    (overall, spec_ref_mode)
}

pub fn detect_test_runner(folder_path: &Path) -> Option<DetectedTestRunner> {
    if folder_path.join("Cargo.toml").exists() {
        return Some(DetectedTestRunner {
            command: "cargo test".to_string(),
            program: "cargo".to_string(),
            args: vec!["test".to_string()],
        });
    }

    let pkg_path = folder_path.join("package.json");
    if pkg_path.exists() {
        if let Ok(content) = fs::read_to_string(&pkg_path) {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
                let has_vitest_dep = json
                    .get("devDependencies")
                    .and_then(|d| d.get("vitest"))
                    .is_some()
                    || json
                        .get("dependencies")
                        .and_then(|d| d.get("vitest"))
                        .is_some();

                let test_script = json
                    .get("scripts")
                    .and_then(|s| s.get("test"))
                    .and_then(|t| t.as_str())
                    .unwrap_or("");

                let is_npm_placeholder = test_script.trim()
                    == "echo \"Error: no test specified\" && exit 1";

                if has_vitest_dep && !test_script.contains("vitest") {
                    return Some(DetectedTestRunner {
                        command: "npx vitest run".to_string(),
                        program: if cfg!(windows) { "cmd".to_string() } else { "npx".to_string() },
                        args: if cfg!(windows) {
                            vec!["/C".to_string(), "npx".to_string(), "vitest".to_string(), "run".to_string()]
                        } else {
                            vec!["vitest".to_string(), "run".to_string()]
                        },
                    });
                }

                if !test_script.trim().is_empty() && !is_npm_placeholder {
                    return Some(DetectedTestRunner {
                        command: "npm test".to_string(),
                        program: if cfg!(windows) { "cmd".to_string() } else { "npm".to_string() },
                        args: if cfg!(windows) {
                            vec!["/C".to_string(), "npm".to_string(), "test".to_string()]
                        } else {
                            vec!["test".to_string()]
                        },
                    });
                }
            }
        }
    }

    if folder_path.join("pubspec.yaml").exists() {
        return Some(DetectedTestRunner {
            command: "flutter test".to_string(),
            program: if cfg!(windows) { "cmd".to_string() } else { "flutter".to_string() },
            args: if cfg!(windows) {
                vec!["/C".to_string(), "flutter".to_string(), "test".to_string()]
            } else {
                vec!["test".to_string()]
            },
        });
    }

    if folder_path.join("pyproject.toml").exists() || folder_path.join("pytest.ini").exists() {
        return Some(DetectedTestRunner {
            command: "pytest".to_string(),
            program: "pytest".to_string(),
            args: Vec::new(),
        });
    }

    None
}

fn new_hidden_command(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd
}

pub fn scan_workspace_spec_ref(folder_path: &str) -> (Vec<SpecRefViolation>, Option<String>) {
    let root = Path::new(folder_path);
    if !root.exists() {
        return (Vec::new(), Some("Pasta do workspace não encontrada.".to_string()));
    }

    let git_check = new_hidden_command("git")
        .args(["rev-parse", "--is-inside-work-tree"])
        .current_dir(root)
        .output();

    let is_git = git_check
        .map(|o| o.status.success())
        .unwrap_or(false);

    if !is_git {
        return (
            Vec::new(),
            Some("Workspace não é um repositório Git; varredura SPEC-REF ignorada.".to_string()),
        );
    }

    let status_out = match new_hidden_command("git")
        .args(["status", "--porcelain"])
        .current_dir(root)
        .output()
    {
        Ok(o) if o.status.success() => String::from_utf8_lossy(&o.stdout).to_string(),
        _ => return (Vec::new(), Some("Falha ao consultar git status.".to_string())),
    };

    let mut all_violations = Vec::new();

    for line in status_out.lines() {
        if line.len() < 4 {
            continue;
        }
        let status_code = &line[0..2];
        if status_code.contains('D') {
            continue;
        }
        let rel_path = line[3..].trim().trim_matches('"');
        if !is_supported_code_file(rel_path) {
            continue;
        }

        let abs_path = root.join(rel_path);
        let Ok(meta) = fs::metadata(&abs_path) else {
            continue;
        };
        if !meta.is_file() || meta.len() > MAX_SCAN_FILE_BYTES {
            continue;
        }

        let diff_text = if status_code == "??" {
            // Untracked file: synthesize unified diff additions for all lines
            let Ok(bytes) = fs::read(&abs_path) else {
                continue;
            };
            if bytes.contains(&0) {
                continue;
            }
            let content = String::from_utf8_lossy(&bytes);
            let mut synthetic = String::from("@@ -0,0 +1,1 @@\n");
            for l in content.lines() {
                synthetic.push('+');
                synthetic.push_str(l);
                synthetic.push('\n');
            }
            synthetic
        } else {
            let diff_out = new_hidden_command("git")
                .args(["diff", "--unified=3", "HEAD", "--", rel_path])
                .current_dir(root)
                .output();
            match diff_out {
                Ok(o) if o.status.success() => String::from_utf8_lossy(&o.stdout).to_string(),
                _ => continue,
            }
        };

        all_violations.extend(scan_spec_ref_in_diff(rel_path, &diff_text));
    }

    (all_violations, None)
}

fn kill_process_tree(pid: u32) {
    #[cfg(windows)]
    {
        let mut kill_cmd = new_hidden_command("taskkill");
        kill_cmd.args(["/F", "/T", "/PID", &pid.to_string()]);
        let _ = kill_cmd.output();
    }
    #[cfg(not(windows))]
    {
        let mut kill_cmd = Command::new("kill");
        kill_cmd.args(["-9", &pid.to_string()]);
        let _ = kill_cmd.output();
    }
}

fn read_pipe_to_string<R: Read + Send + 'static>(pipe: Option<R>) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut buf = String::new();
        if let Some(mut r) = pipe {
            let mut bytes = Vec::new();
            let _ = r.read_to_end(&mut bytes);
            buf = String::from_utf8_lossy(&bytes).to_string();
        }
        buf
    })
}

/// Cancela qualquer verificação de guardrails em andamento para o projeto informado.
/// SPEC-REF: RUNNER-04, RUNNER-05
#[tauri::command]
pub fn cancel_guardrails_verification(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<(), String> {
    let mut procs = state.guardrail_processes.lock().map_err(|e| e.to_string())?;
    if let Some(pid) = procs.remove(&project_id) {
        kill_process_tree(pid);
    }
    Ok(())
}

/// Inicia verificação determinística (SPEC-REF + Test Runner) em processo filho isolado com timeout de 120s.
/// SPEC-REF: RUNNER-02, RUNNER-03, RUNNER-04
#[tauri::command]
pub fn start_guardrails_verification(
    app: AppHandle,
    state: State<'_, AppState>,
    project_id: String,
    folder_path: String,
    has_locked_task: bool,
    locked_task_id: Option<String>,
) -> Result<(), String> {
    // Cancela execução anterior do mesmo projeto antes de iniciar nova
    {
        let mut procs = state.guardrail_processes.lock().map_err(|e| e.to_string())?;
        if let Some(prev_pid) = procs.remove(&project_id) {
            kill_process_tree(prev_pid);
        }
    }

    let procs_map: Arc<Mutex<HashMap<String, u32>>> = Arc::clone(&state.guardrail_processes);
    let event_name = format!("guardrails-result-{}", project_id);

    std::thread::spawn(move || {
        let started = Instant::now();
        let _ = &locked_task_id;
        let (violations, spec_note) = scan_workspace_spec_ref(&folder_path);
        let runner = detect_test_runner(Path::new(&folder_path));

        let Some(runner) = runner else {
            let (overall_status, spec_ref_mode) =
                resolve_overall_status(has_locked_task, &violations, "not_detected");
            let result = GuardrailVerificationResult {
                project_id,
                overall_status,
                spec_ref_mode,
                spec_ref_violations: violations,
                spec_ref_note: spec_note,
                test_status: "not_detected".to_string(),
                test_command: None,
                test_exit_code: None,
                test_output: String::new(),
                duration_ms: started.elapsed().as_millis() as u64,
            };
            let _ = app.emit(&event_name, result);
            return;
        };

        let mut cmd = new_hidden_command(&runner.program);
        cmd.args(&runner.args)
            .current_dir(&folder_path)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(err) => {
                let (overall_status, spec_ref_mode) =
                    resolve_overall_status(has_locked_task, &violations, "failed");
                let result = GuardrailVerificationResult {
                    project_id,
                    overall_status,
                    spec_ref_mode,
                    spec_ref_violations: violations,
                    spec_ref_note: spec_note,
                    test_status: "failed".to_string(),
                    test_command: Some(runner.command),
                    test_exit_code: None,
                    test_output: format!("Falha ao iniciar runner: {}", err),
                    duration_ms: started.elapsed().as_millis() as u64,
                };
                let _ = app.emit(&event_name, result);
                return;
            }
        };

        let pid = child.id();
        if let Ok(mut map) = procs_map.lock() {
            map.insert(project_id.clone(), pid);
        }

        let stdout_handle = read_pipe_to_string(child.stdout.take());
        let stderr_handle = read_pipe_to_string(child.stderr.take());

        let timeout = Duration::from_secs(120);
        let mut timed_out = false;
        let mut cancelled = false;
        let mut exit_code: Option<i32> = None;

        loop {
            let still_active = procs_map
                .lock()
                .map(|m| m.get(&project_id).copied() == Some(pid))
                .unwrap_or(false);

            if !still_active {
                cancelled = true;
                kill_process_tree(pid);
                let _ = child.wait();
                break;
            }

            match child.try_wait() {
                Ok(Some(status)) => {
                    exit_code = status.code();
                    break;
                }
                Ok(None) => {
                    if started.elapsed() >= timeout {
                        timed_out = true;
                        kill_process_tree(pid);
                        let _ = child.wait();
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(100));
                }
                Err(_) => {
                    break;
                }
            }
        }

        if let Ok(mut map) = procs_map.lock() {
            if map.get(&project_id).copied() == Some(pid) {
                map.remove(&project_id);
            }
        }

        if cancelled {
            return;
        }

        let stdout_str = stdout_handle.join().unwrap_or_default();
        let stderr_str = stderr_handle.join().unwrap_or_default();
        let combined_output = if stderr_str.trim().is_empty() {
            stdout_str
        } else if stdout_str.trim().is_empty() {
            stderr_str
        } else {
            format!("{}\n{}", stdout_str, stderr_str)
        };

        let test_status = if timed_out {
            "timeout".to_string()
        } else if exit_code == Some(0) {
            "passed".to_string()
        } else {
            "failed".to_string()
        };

        let (overall_status, spec_ref_mode) =
            resolve_overall_status(has_locked_task, &violations, &test_status);

        let result = GuardrailVerificationResult {
            project_id,
            overall_status,
            spec_ref_mode,
            spec_ref_violations: violations,
            spec_ref_note: spec_note,
            test_status,
            test_command: Some(runner.command),
            test_exit_code: exit_code,
            test_output: if timed_out {
                format!("{}\n[TIMEOUT] Processo encerrado após 120 segundos.", combined_output)
            } else {
                combined_output
            },
            duration_ms: started.elapsed().as_millis() as u64,
        };

        let _ = app.emit(&event_name, result);
    });

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_spec_ref_detects_missing_and_present_tags() {
        let diff = "\
@@ -1,2 +1,10 @@
+/// SPEC-REF: GUARD-01
+pub fn documented_fn() {}
+
+pub fn undocumented_fn() {}
+
+export async function fetchAudit() {}
+// SPEC-REF: GUARD-01
+export function taggedExport() {}
";
        let rs_violations = scan_spec_ref_in_diff("src-tauri/src/demo.rs", diff);
        assert_eq!(rs_violations.len(), 1);
        assert_eq!(rs_violations[0].symbol, "pub fn undocumented_fn");

        let ts_violations = scan_spec_ref_in_diff("src/lib/demo.ts", diff);
        assert_eq!(ts_violations.len(), 1);
        assert_eq!(ts_violations[0].symbol, "export async function fetchAudit");
    }

    #[test]
    fn test_spec_ref_enforced_vs_advisory_status() {
        let violations = vec![SpecRefViolation {
            file_path: "src/a.ts".to_string(),
            line_number: 10,
            symbol: "export function demo".to_string(),
        }];

        let (status_enforced, mode_enforced) =
            resolve_overall_status(true, &violations, "passed");
        assert_eq!(status_enforced, "failed");
        assert_eq!(mode_enforced, "enforced");

        let (status_advisory, mode_advisory) =
            resolve_overall_status(false, &violations, "passed");
        assert_eq!(status_advisory, "passed");
        assert_eq!(mode_advisory, "advisory");
    }

    #[test]
    fn test_detect_test_runner_manifests() {
        let base = std::env::temp_dir().join(format!("veu_guardrails_test_{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&base).unwrap();

        // 1. Cargo.toml
        let cargo_dir = base.join("rust_proj");
        fs::create_dir_all(&cargo_dir).unwrap();
        fs::write(cargo_dir.join("Cargo.toml"), "[package]\nname=\"x\"\n").unwrap();
        assert_eq!(detect_test_runner(&cargo_dir).unwrap().command, "cargo test");

        // 2. package.json with npm init placeholder -> None
        let placeholder_dir = base.join("node_placeholder");
        fs::create_dir_all(&placeholder_dir).unwrap();
        fs::write(
            placeholder_dir.join("package.json"),
            r#"{"scripts":{"test":"echo \"Error: no test specified\" && exit 1"}}"#,
        )
        .unwrap();
        assert!(detect_test_runner(&placeholder_dir).is_none());

        // 3. package.json with vitest devDependency -> npx vitest run
        let vitest_dir = base.join("node_vitest");
        fs::create_dir_all(&vitest_dir).unwrap();
        fs::write(
            vitest_dir.join("package.json"),
            r#"{"devDependencies":{"vitest":"^1.0.0"}}"#,
        )
        .unwrap();
        assert_eq!(
            detect_test_runner(&vitest_dir).unwrap().command,
            "npx vitest run"
        );

        // 4. pubspec.yaml -> flutter test
        let flutter_dir = base.join("flutter_proj");
        fs::create_dir_all(&flutter_dir).unwrap();
        fs::write(flutter_dir.join("pubspec.yaml"), "name: app\n").unwrap();
        assert_eq!(
            detect_test_runner(&flutter_dir).unwrap().command,
            "flutter test"
        );

        // 5. pytest.ini -> pytest
        let py_dir = base.join("py_proj");
        fs::create_dir_all(&py_dir).unwrap();
        fs::write(py_dir.join("pytest.ini"), "[pytest]\n").unwrap();
        assert_eq!(detect_test_runner(&py_dir).unwrap().command, "pytest");

        let _ = fs::remove_dir_all(&base);
    }
}
