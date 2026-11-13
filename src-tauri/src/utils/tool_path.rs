use std::path::PathBuf;

pub fn resolve_tool_path(tool: &str) -> (PathBuf, Option<PathBuf>) {
    #[cfg(windows)]
    {
        let local_app_data = std::env::var("LOCALAPPDATA").ok();
        let user_profile = std::env::var("USERPROFILE").ok();
        let app_data = std::env::var("APPDATA").ok();

        if tool.eq_ignore_ascii_case("agy") {
            if let Some(ref lad) = local_app_data {
                let agy_path = PathBuf::from(lad).join("agy").join("bin").join("agy.exe");
                if agy_path.exists() {
                    let bin_dir = agy_path.parent().map(|p| p.to_path_buf());
                    return (agy_path, bin_dir);
                }
            }
            if let Some(ref up) = user_profile {
                let agy_path = PathBuf::from(up).join("AppData").join("Local").join("agy").join("bin").join("agy.exe");
                if agy_path.exists() {
                    let bin_dir = agy_path.parent().map(|p| p.to_path_buf());
                    return (agy_path, bin_dir);
                }
            }
        } else if tool.eq_ignore_ascii_case("claude") {
            if let Some(ref up) = user_profile {
                let claude_path = PathBuf::from(up).join(".local").join("bin").join("claude.exe");
                if claude_path.exists() {
                    let bin_dir = claude_path.parent().map(|p| p.to_path_buf());
                    return (claude_path, bin_dir);
                }
            }
            if let Some(ref ad) = app_data {
                let npm_cmd = PathBuf::from(ad).join("npm").join("claude.cmd");
                if npm_cmd.exists() {
                    let bin_dir = npm_cmd.parent().map(|p| p.to_path_buf());
                    return (npm_cmd, bin_dir);
                }
            }
        } else if tool.eq_ignore_ascii_case("muse") {
            if let Some(ref lad) = local_app_data {
                let muse_cmd = PathBuf::from(lad).join("Programs").join("muse").join("muse.cmd");
                if muse_cmd.exists() {
                    let bin_dir = muse_cmd.parent().map(|p| p.to_path_buf());
                    return (muse_cmd, bin_dir);
                }
                let muse_exe = PathBuf::from(lad).join("Programs").join("muse").join("muse.exe");
                if muse_exe.exists() {
                    let bin_dir = muse_exe.parent().map(|p| p.to_path_buf());
                    return (muse_exe, bin_dir);
                }
            }
        }

        // Verifica %APPDATA%\npm\<tool>.cmd
        if let Some(ref ad) = app_data {
            let npm_cmd = PathBuf::from(ad).join("npm").join(format!("{}.cmd", tool));
            if npm_cmd.exists() {
                let bin_dir = npm_cmd.parent().map(|p| p.to_path_buf());
                return (npm_cmd, bin_dir);
            }
        }

        // Fallback dinâmico via where.exe
        use std::os::windows::process::CommandExt;
        let mut check_cmd = std::process::Command::new("where.exe");
        check_cmd.arg(tool);
        check_cmd.creation_flags(0x08000000);
        if let Ok(output) = check_cmd.output() {
            if output.status.success() {
                if let Ok(text) = String::from_utf8(output.stdout) {
                    if let Some(first_line) = text.lines().next() {
                        let path = PathBuf::from(first_line.trim());
                        if path.exists() {
                            let bin_dir = path.parent().map(|p| p.to_path_buf());
                            return (path, bin_dir);
                        }
                    }
                }
            }
        }
    }
    (PathBuf::from(tool), None)
}

pub fn is_tool_installed(tool: &str) -> bool {
    let (resolved, _) = resolve_tool_path(tool);
    if resolved.is_absolute() && resolved.exists() {
        return true;
    }

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut cmd = std::process::Command::new("where.exe");
        cmd.arg(tool);
        cmd.creation_flags(0x08000000);
        if let Ok(output) = cmd.output() {
            if output.status.success() {
                return true;
            }
        }
    }

    #[cfg(not(windows))]
    {
        if let Ok(output) = std::process::Command::new("which").arg(tool).output() {
            if output.status.success() {
                return true;
            }
        }
    }

    false
}
