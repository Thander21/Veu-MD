use crate::state::FileNode;
use crate::utils::base64::{decode_base64, encode_base64};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct SearchMatch {
    pub file_path: String,
    pub relative_path: String,
    pub file_name: String,
    pub line_number: usize,
    pub line_text: String,
    pub match_start: usize,
    pub match_end: usize,
}

#[tauri::command]
pub async fn read_dir_tree(path: String) -> Result<Vec<FileNode>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = Path::new(&path);
        if !root.exists() {
            // Tolerância de até 100ms caso o disco esteja acordando de suspensão/spin-down
            std::thread::sleep(std::time::Duration::from_millis(100));
            if !root.exists() {
                return Err(format!("Caminho não existe: {}", path));
            }
        }
        scan_directory_with_depth(root, 0, 25)
    })
    .await
    .map_err(|e| format!("Erro de execução assíncrona: {}", e))?
}

fn scan_directory_with_depth(dir: &Path, depth: usize, max_depth: usize) -> Result<Vec<FileNode>, String> {
    let mut entries = Vec::new();
    let read_dir = match fs::read_dir(dir) {
        Ok(rd) => rd,
        Err(e) => {
            if depth == 0 {
                // Se falhou no diretório raiz, tenta mais uma vez com breve delay (disco acordando)
                std::thread::sleep(std::time::Duration::from_millis(80));
                fs::read_dir(dir).map_err(|e2| e2.to_string())?
            } else {
                return Err(e.to_string());
            }
        }
    };

    let mut dirs_list = Vec::new();
    let mut files_list = Vec::new();

    for entry in read_dir.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();

        if name == ".git"
            || name == "node_modules"
            || name == "target"
            || name == ".DS_Store"
            || name == "Thumbs.db"
            || name == "$RECYCLE.BIN"
            || name == "System Volume Information"
        {
            continue;
        }

        let is_dir = path.is_dir();
        let extension = if is_dir {
            None
        } else {
            path.extension().and_then(|s| s.to_str()).map(|s| s.to_lowercase())
        };

        let children = if is_dir {
            if depth >= max_depth {
                Some(Vec::new())
            } else {
                // Resiliência: se uma subpasta for inacessível ou falhar, preserva as demais pastas
                match scan_directory_with_depth(&path, depth + 1, max_depth) {
                    Ok(sub_nodes) => Some(sub_nodes),
                    Err(_) => Some(Vec::new()),
                }
            }
        } else {
            None
        };

        let node = FileNode {
            name,
            path: path.to_string_lossy().to_string(),
            is_dir,
            extension,
            children,
        };

        if is_dir {
            dirs_list.push(node);
        } else {
            files_list.push(node);
        }
    }

    dirs_list.sort_by_cached_key(|a| a.name.to_lowercase());
    files_list.sort_by_cached_key(|a| a.name.to_lowercase());

    entries.extend(dirs_list);
    entries.extend(files_list);

    Ok(entries)
}

fn validate_no_parent_traversal(path: &str) -> Result<(), String> {
    if Path::new(path)
        .components()
        .any(|c| matches!(c, Component::ParentDir))
    {
        return Err(format!("Segmento '..' não permitido no caminho: {}", path));
    }
    Ok(())
}

#[tauri::command]
pub fn read_text_file(path: String) -> Result<String, String> {
    validate_no_parent_traversal(&path)?;
    let bytes = fs::read(&path).map_err(|e| format!("Erro ao ler arquivo: {}", e))?;
    // Ler com perda faria o próximo auto-save estragar o arquivo
    String::from_utf8(bytes).map_err(|_| "NOT_UTF8: o arquivo não está em UTF-8".to_string())
}

#[tauri::command]
pub fn read_file_base64(path: String) -> Result<String, String> {
    validate_no_parent_traversal(&path)?;
    let bytes = fs::read(&path).map_err(|e| format!("Erro ao ler arquivo: {}", e))?;
    let ext = Path::new(&path)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mime = match ext.as_str() {
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        _ => "application/octet-stream",
    };
    let b64 = encode_base64(&bytes);
    Ok(format!("data:{};base64,{}", mime, b64))
}

#[tauri::command]
pub fn write_text_file(
    path: String,
    content: String,
    create_new: Option<bool>,
    expected: Option<String>,
) -> Result<(), String> {
    write_text_to_disk(&path, &content, create_new.unwrap_or(false), expected.as_deref())
}

fn display_name(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string_lossy().to_string())
}

/// Grava o texto. Com `create_new`, recusa um arquivo que já existe. Com `expected`, recusa um
/// arquivo cujo conteúdo não é o esperado nem o que seria gravado.
fn write_text_to_disk(
    path: &str,
    content: &str,
    create_new: bool,
    expected: Option<&str>,
) -> Result<(), String> {
    validate_no_parent_traversal(path)?;
    let target = Path::new(path);
    if let Some(parent) = target.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    if create_new {
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(target)
            .map_err(|e| {
                if target.exists() {
                    format!("Já existe um arquivo com o nome \"{}\"", display_name(target))
                } else {
                    format!("Erro ao criar arquivo: {}", e)
                }
            })?;
        return file
            .write_all(content.as_bytes())
            .map_err(|e| format!("Erro ao salvar arquivo: {}", e));
    }
    if let Ok(current) = fs::read(target) {
        let Ok(current) = std::str::from_utf8(&current) else {
            return Err(format!(
                "\"{}\" não está em UTF-8 no disco e foi mantido como estava",
                display_name(target)
            ));
        };
        if expected.is_some_and(|e| current != e && current != content) {
            return Err("CHANGED_ON_DISK: o arquivo mudou no disco".to_string());
        }
    }
    fs::write(target, content).map_err(|e| format!("Erro ao salvar arquivo: {}", e))
}

#[tauri::command]
pub fn create_entry(path: String, is_dir: bool) -> Result<(), String> {
    validate_no_parent_traversal(&path)?;
    let p = Path::new(&path);
    if p.exists() {
        return Err("Arquivo ou pasta já existe".to_string());
    }
    if is_dir {
        fs::create_dir_all(p).map_err(|e| e.to_string())
    } else {
        if let Some(parent) = p.parent() {
            if !parent.exists() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
        }
        fs::write(p, "").map_err(|e| e.to_string())
    }
}

#[tauri::command]
pub fn rename_entry(old_path: String, new_path: String) -> Result<(), String> {
    validate_no_parent_traversal(&old_path)?;
    validate_no_parent_traversal(&new_path)?;
    let (old, new) = (Path::new(&old_path), Path::new(&new_path));
    // No Windows, fs::rename substitui o destino. Só o próprio item, em outra caixa, pode "existir"
    if fs::symlink_metadata(new).is_ok() {
        let same_item = matches!((old.canonicalize(), new.canonicalize()), (Ok(a), Ok(b)) if a == b);
        if !same_item {
            return Err(format!(
                "Já existe um arquivo ou pasta com o nome \"{}\"",
                display_name(new)
            ));
        }
    }
    fs::rename(old, new).map_err(|e| e.to_string())
}

pub fn validate_safe_deletion_path(path: &str) -> Result<std::path::PathBuf, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Caminho não pode ser vazio".to_string());
    }
    validate_no_parent_traversal(trimmed)?;

    let p = Path::new(trimmed);
    if !p.exists() {
        return Err("Caminho não existe".to_string());
    }

    let canonical = p.canonicalize().map_err(|e| format!("Caminho inválido: {}", e))?;
    let components: Vec<_> = canonical.components().collect();

    if components.len() <= 1 {
        return Err("Não é permitido excluir a raiz do sistema de arquivos".to_string());
    }

    #[cfg(windows)]
    if components.len() <= 2 {
        return Err("Não é permitido excluir a raiz de uma unidade de disco".to_string());
    }

    #[cfg(windows)]
    {
        let lower = canonical.to_string_lossy().to_lowercase();
        if lower.ends_with(":\\windows") || lower.contains(":\\windows\\") || lower.ends_with(":\\windows\\system32") {
            return Err("Não é permitido excluir diretórios de sistema do Windows".to_string());
        }
    }

    Ok(canonical)
}

#[tauri::command]
pub fn delete_entry(path: String) -> Result<(), String> {
    let canonical = validate_safe_deletion_path(&path)?;
    if canonical.is_dir() {
        fs::remove_dir_all(&canonical).map_err(|e| e.to_string())
    } else {
        fs::remove_file(&canonical).map_err(|e| e.to_string())
    }
}

#[tauri::command]
pub fn save_image_asset(base_dir: String, filename: String, base64_data: String) -> Result<String, String> {
    let assets_dir = Path::new(&base_dir).join("assets");
    if !assets_dir.exists() {
        fs::create_dir_all(&assets_dir).map_err(|e| e.to_string())?;
    }

    let file_os_str = Path::new(&filename)
        .file_name()
        .ok_or_else(|| "Nome de arquivo inválido".to_string())?;
    let safe_filename = file_os_str.to_string_lossy().to_string();
    if safe_filename.is_empty() || safe_filename == "." || safe_filename == ".." {
        return Err("Nome de arquivo inseguro ou inválido".to_string());
    }

    let target_path = assets_dir.join(&safe_filename);
    let comma_idx = base64_data.find(',').map(|i| i + 1).unwrap_or(0);
    let raw_payload = &base64_data[comma_idx..];

    let bytes = decode_base64(raw_payload)?;
    fs::write(&target_path, bytes).map_err(|e| format!("Erro ao salvar imagem binária: {}", e))?;

    Ok(format!("./assets/{}", safe_filename))
}

fn strip_unc_path(p: &Path) -> String {
    let s = p.to_string_lossy().to_string();
    if let Some(stripped) = s.strip_prefix(r"\\?\") {
        stripped.to_string()
    } else {
        s
    }
}

#[tauri::command]
pub fn move_entry(source_path: String, destination_folder: String) -> Result<String, String> {
    let source = Path::new(&source_path);
    if !source.exists() {
        return Err(format!("Origem não existe: {}", source_path));
    }
    let dest_folder = Path::new(&destination_folder);
    if !dest_folder.exists() || !dest_folder.is_dir() {
        return Err(format!("Pasta de destino inválida: {}", destination_folder));
    }

    let source_canonical = source.canonicalize().map_err(|e| e.to_string())?;
    let dest_canonical = dest_folder.canonicalize().map_err(|e| e.to_string())?;

    // Prevenção de movimentação circular (ex: mover pasta para dentro de si mesma ou de uma subpasta)
    if source_canonical.is_dir() && dest_canonical.starts_with(&source_canonical) {
        return Err("Não é permitido mover uma pasta para dentro de si mesma ou de suas subpastas".to_string());
    }

    let file_name = source_canonical
        .file_name()
        .ok_or_else(|| "Nome de arquivo/pasta inválido".to_string())?;
    let target_path = dest_canonical.join(file_name);

    if target_path.exists() {
        return Err(format!("Já existe um item com o nome {:?} na pasta de destino", file_name.to_string_lossy()));
    }

    fs::rename(&source_canonical, &target_path).map_err(|e| format!("Erro ao mover item: {}", e))?;
    // Na mesma escrita do pedido, que é a da árvore: por rede ou junção o caminho canônico é outro
    Ok(dest_folder.join(file_name).to_string_lossy().to_string())
}

fn copy_dir_all(src: &Path, dst: &Path) -> std::io::Result<()> {
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let ty = entry.file_type()?;
        let dest_child = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_all(&entry.path(), &dest_child)?;
        } else {
            fs::copy(entry.path(), dest_child)?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn duplicate_entry(path: String) -> Result<String, String> {
    let src = Path::new(&path);
    if !src.exists() {
        return Err(format!("Item não existe: {}", path));
    }

    let parent = src.parent().ok_or_else(|| "Diretório pai inválido".to_string())?;
    let file_stem = src.file_stem().and_then(|s| s.to_str()).unwrap_or("arquivo");
    let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("");

    let mut counter = 1;
    let mut new_path: PathBuf;
    loop {
        let suffix = if counter == 1 {
            "_copia".to_string()
        } else {
            format!("_copia_{}", counter)
        };

        let new_file_name = if ext.is_empty() {
            format!("{}{}", file_stem, suffix)
        } else {
            format!("{}{}.{}", file_stem, suffix, ext)
        };

        new_path = parent.join(&new_file_name);
        if !new_path.exists() {
            break;
        }
        counter += 1;
    }

    if src.is_dir() {
        copy_dir_all(src, &new_path).map_err(|e| format!("Erro ao duplicar diretório: {}", e))?;
    } else {
        fs::copy(src, &new_path).map_err(|e| format!("Erro ao duplicar arquivo: {}", e))?;
    }

    Ok(strip_unc_path(&new_path))
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err(format!("Caminho não existe: {}", path));
    }

    #[cfg(windows)]
    {
        let clean_path = path.replace('/', "\\");
        std::process::Command::new("explorer.exe")
            .arg(format!("/select,{}", clean_path))
            .spawn()
            .map_err(|e| format!("Erro ao abrir Explorer do Windows: {}", e))?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("-R")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Erro ao revelar no Finder: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        let open_dir = if target.is_dir() { target } else { target.parent().unwrap_or(target) };
        std::process::Command::new("xdg-open")
            .arg(open_dir)
            .spawn()
            .map_err(|e| format!("Erro ao abrir gerenciador de arquivos: {}", e))?;
    }

    Ok(())
}

#[tauri::command]
pub async fn search_in_files(
    folder_path: String,
    query: String,
    match_case: Option<bool>,
    match_whole_word: Option<bool>,
    max_results: Option<usize>,
) -> Result<Vec<SearchMatch>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        search_in_files_sync(folder_path, query, match_case, match_whole_word, max_results)
    })
    .await
    .map_err(|e| format!("Erro de execução assíncrona: {}", e))?
}

struct SearchCtx {
    root: PathBuf,
    query_for_search: String,
    is_case_sensitive: bool,
    is_whole_word: bool,
    limit: usize,
    results: Vec<SearchMatch>,
}

impl SearchCtx {
    fn limit_reached(&self) -> bool {
        self.results.len() >= self.limit
    }
}

fn search_in_files_sync(
    folder_path: String,
    query: String,
    match_case: Option<bool>,
    match_whole_word: Option<bool>,
    max_results: Option<usize>,
) -> Result<Vec<SearchMatch>, String> {
    let trimmed_query = query.trim();
    if trimmed_query.is_empty() {
        return Ok(Vec::new());
    }

    let root = Path::new(&folder_path);
    if !root.exists() {
        return Err(format!("Diretório não encontrado: {}", folder_path));
    }

    let is_case_sensitive = match_case.unwrap_or(false);
    let query_for_search = if is_case_sensitive {
        trimmed_query.to_string()
    } else {
        trimmed_query.to_lowercase()
    };

    let mut ctx = SearchCtx {
        root: root.to_path_buf(),
        query_for_search,
        is_case_sensitive,
        is_whole_word: match_whole_word.unwrap_or(false),
        limit: max_results.unwrap_or(500),
        results: Vec::new(),
    };
    search_dir_recursive(root, &mut ctx);
    Ok(ctx.results)
}

fn search_dir_recursive(current_dir: &Path, ctx: &mut SearchCtx) {
    if ctx.limit_reached() {
        return;
    }
    let Ok(read_dir) = fs::read_dir(current_dir) else {
        return;
    };

    for entry in read_dir.flatten() {
        if ctx.limit_reached() {
            return;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();

        if path.is_dir() {
            if name == ".git"
                || name == "node_modules"
                || name == "target"
                || name == "dist"
                || name == ".tauri"
                || name == ".specs"
                || name == ".cache"
                || name == "build"
            {
                continue;
            }
            search_dir_recursive(&path, ctx);
        } else {
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase();

            let is_searchable = matches!(
                ext.as_str(),
                "md" | "markdown"
                    | "txt"
                    | "json"
                    | "yaml"
                    | "yml"
                    | "toml"
                    | "csv"
                    | "xml"
                    | "css"
                    | "html"
                    | "js"
                    | "ts"
                    | "svelte"
            );

            if !is_searchable {
                continue;
            }
            if let Ok(metadata) = entry.metadata() {
                if metadata.len() > 5 * 1024 * 1024 {
                    continue;
                }
            }
            let relative_path = path
                .strip_prefix(&ctx.root)
                .map(|p| p.to_string_lossy().replace('\\', "/"))
                .unwrap_or_else(|_| name.clone());

            scan_file_for_matches(&path, relative_path, name, ctx);
        }
    }
}

fn scan_file_for_matches(
    file_path: &Path,
    relative_path: String,
    file_name: String,
    ctx: &mut SearchCtx,
) {
    let Ok(content) = fs::read_to_string(file_path) else {
        return;
    };

    for (line_idx, line) in content.lines().enumerate() {
        if ctx.limit_reached() {
            return;
        }

        let line_for_search = if ctx.is_case_sensitive {
            line.to_string()
        } else {
            line.to_lowercase()
        };

        let mut start_pos = 0;
        while let Some(found_idx) = line_for_search[start_pos..].find(&ctx.query_for_search) {
            let actual_idx = start_pos + found_idx;
            let match_end = actual_idx + ctx.query_for_search.len();

            let is_valid = if ctx.is_whole_word {
                let before_ok = if actual_idx == 0 {
                    true
                } else {
                    let prev_char = line_for_search[..actual_idx].chars().last().unwrap_or(' ');
                    !prev_char.is_alphanumeric() && prev_char != '_'
                };

                let after_ok = if match_end >= line_for_search.len() {
                    true
                } else {
                    let next_char = line_for_search[match_end..].chars().next().unwrap_or(' ');
                    !next_char.is_alphanumeric() && next_char != '_'
                };

                before_ok && after_ok
            } else {
                true
            };

            if is_valid {
                let display_line = if line.chars().count() > 400 {
                    line.chars().take(400).collect::<String>()
                } else {
                    line.to_string()
                };

                ctx.results.push(SearchMatch {
                    file_path: file_path.to_string_lossy().to_string(),
                    relative_path: relative_path.clone(),
                    file_name: file_name.clone(),
                    line_number: line_idx + 1,
                    line_text: display_line,
                    match_start: actual_idx,
                    match_end,
                });

                if ctx.limit_reached() {
                    return;
                }
            }

            start_pos = actual_idx + ctx.query_for_search.len().max(1);
            if start_pos >= line_for_search.len() {
                break;
            }
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct FileDiffEntry {
    pub path: String,
    pub status: String,
    pub additions: usize,
    pub deletions: usize,
    pub diff: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct GitFileStatusEntry {
    pub path: String,
    pub status: String,
    pub staged: bool,
}

fn new_git_command(root: &Path) -> std::process::Command {
    let mut cmd = std::process::Command::new("git");
    cmd.current_dir(root);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    cmd
}

fn parse_porcelain_line(line: &str) -> Option<(String, String, bool)> {
    if line.len() < 4 {
        return None;
    }
    let bytes = line.as_bytes();
    let x = bytes[0] as char;
    let y = bytes[1] as char;
    let raw_path = &line[3..];
    let cleaned = raw_path.trim().replace('"', "");
    let rel_path = if let Some((_, new_p)) = cleaned.split_once(" -> ") {
        new_p.replace('\\', "/")
    } else {
        cleaned.replace('\\', "/")
    };

    if x == '?' && y == '?' {
        return Some((rel_path, "untracked".to_string(), false));
    }

    let staged = x != ' ' && x != '?' && y == ' ';
    let code = if y != ' ' { y } else { x };
    let status = match code {
        'A' => "added",
        'D' => "deleted",
        'M' | 'R' | 'C' => "modified",
        _ => "modified",
    };

    Some((rel_path, status.to_string(), staged))
}

#[tauri::command]
pub async fn get_git_status(folder_path: String) -> Result<Vec<GitFileStatusEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || get_git_status_sync(&folder_path))
        .await
        .map_err(|e| format!("Erro de execução assíncrona: {}", e))?
}

fn git_prefix_for_folder(folder: &Path) -> String {
    let start = std::fs::canonicalize(folder).unwrap_or_else(|_| folder.to_path_buf());
    let mut current: Option<&Path> = Some(start.as_path());
    while let Some(dir) = current {
        if dir.join(".git").exists() {
            match start.strip_prefix(dir) {
                Ok(rel) if !rel.as_os_str().is_empty() => {
                    let mut prefix = rel.to_string_lossy().replace('\\', "/");
                    prefix.push('/');
                    return prefix;
                }
                _ => return String::new(),
            }
        }
        current = dir.parent();
    }
    String::new()
}

fn get_git_status_sync(folder_path: &str) -> Result<Vec<GitFileStatusEntry>, String> {
    let root = Path::new(folder_path);
    if !root.exists() || !root.is_dir() {
        return Ok(Vec::new());
    }

    let status_output = new_git_command(root)
        .args(["status", "--porcelain", "-uall"])
        .output();

    let output = match status_output {
        Ok(o) if o.status.success() => String::from_utf8_lossy(&o.stdout).to_string(),
        _ => return Ok(Vec::new()),
    };

    let prefix = git_prefix_for_folder(root);
    let mut entries = Vec::new();
    for line in output.lines() {
        if let Some((mut path, status, staged)) = parse_porcelain_line(line) {
            if !prefix.is_empty() {
                if let Some(stripped) = path.strip_prefix(&prefix) {
                    path = stripped.to_string();
                } else {
                    continue;
                }
            }
            entries.push(GitFileStatusEntry {
                path,
                status,
                staged,
            });
        }
    }

    Ok(entries)
}

fn split_unified_diff_by_file(raw_diff: &str) -> std::collections::HashMap<String, String> {
    let mut map = std::collections::HashMap::new();
    let mut current_path: Option<String> = None;
    let mut current_chunk = String::new();

    for line in raw_diff.lines() {
        if let Some(rest) = line.strip_prefix("diff --git ") {
            if let Some(prev_path) = current_path.take() {
                map.insert(prev_path, std::mem::take(&mut current_chunk));
            }
            // Formato típico: a/caminho/arquivo b/caminho/arquivo
            let parsed_path = if let Some((_, b_part)) = rest.split_once(" b/") {
                b_part.trim().trim_matches('"').replace('\\', "/")
            } else {
                rest.trim().to_string()
            };
            current_path = Some(parsed_path);
            current_chunk.push_str(line);
            current_chunk.push('\n');
        } else if current_path.is_some() {
            current_chunk.push_str(line);
            current_chunk.push('\n');
        }
    }

    if let Some(prev_path) = current_path {
        map.insert(prev_path, current_chunk);
    }

    map
}

#[tauri::command]
pub async fn get_workspace_diff(folder_path: String) -> Result<Vec<FileDiffEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || get_workspace_diff_sync(&folder_path))
        .await
        .map_err(|e| format!("Erro de execução assíncrona: {}", e))?
}

fn get_workspace_diff_sync(folder_path: &str) -> Result<Vec<FileDiffEntry>, String> {
    let root = Path::new(folder_path);
    if !root.exists() || !root.is_dir() {
        return Ok(Vec::new());
    }

    let status_entries = get_git_status_sync(folder_path)?;
    if status_entries.is_empty() {
        return Ok(Vec::new());
    }

    // PERF-07: uma única chamada git diff para todo o workspace em vez de loop por arquivo
    let mut diff_map = std::collections::HashMap::new();
    let head_diff = new_git_command(root)
        .args(["diff", "--relative", "HEAD"])
        .output();
    match head_diff {
        Ok(o) if o.status.success() => {
            let raw_diff = String::from_utf8_lossy(&o.stdout).to_string();
            if !raw_diff.is_empty() {
                diff_map = split_unified_diff_by_file(&raw_diff);
            }
        }
        _ => {
            // Repositório sem commit inicial (HEAD inexistente): combina unstaged + staged
            if let Ok(o) = new_git_command(root).args(["diff", "--relative"]).output() {
                if o.status.success() {
                    let raw = String::from_utf8_lossy(&o.stdout).to_string();
                    diff_map.extend(split_unified_diff_by_file(&raw));
                }
            }
            if let Ok(o) = new_git_command(root)
                .args(["diff", "--relative", "--cached"])
                .output()
            {
                if o.status.success() {
                    let raw = String::from_utf8_lossy(&o.stdout).to_string();
                    for (k, v) in split_unified_diff_by_file(&raw) {
                        diff_map.entry(k).or_insert(v);
                    }
                }
            }
        }
    }

    let mut entries = Vec::with_capacity(status_entries.len());

    for item in status_entries {
        let mut additions = 0;
        let mut deletions = 0;
        let mut diff_text = String::new();

        if item.status == "untracked" {
            let full_path = root.join(&item.path);
            if let Ok(bytes) = fs::read(&full_path) {
                if bytes.len() <= 512 * 1024 {
                    let content = String::from_utf8_lossy(&bytes);
                    let line_count = content.lines().count();
                    additions = line_count;
                    let mut synth = format!("@@ -0,0 +1,{} @@\n", line_count);
                    for l in content.lines() {
                        synth.push('+');
                        synth.push_str(l);
                        synth.push('\n');
                    }
                    diff_text = synth;
                }
            }
        } else {
            if let Some(chunk) = diff_map.remove(&item.path) {
                diff_text = chunk;
            }
            for l in diff_text.lines() {
                if l.starts_with('+') && !l.starts_with("+++") {
                    additions += 1;
                } else if l.starts_with('-') && !l.starts_with("---") {
                    deletions += 1;
                }
            }
        }

        entries.push(FileDiffEntry {
            path: item.path,
            status: item.status,
            additions,
            deletions,
            diff: diff_text,
        });
    }

    Ok(entries)
}

pub fn validate_path_in_workspace(root: &Path, relative_target: &str) -> Result<PathBuf, String> {
    let trimmed = relative_target.trim();
    if trimmed.is_empty() {
        return Err("Caminho relativo não pode ser vazio".to_string());
    }

    let rel = Path::new(trimmed);
    for comp in rel.components() {
        match comp {
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(format!("Caminho fora do workspace não permitido: {}", relative_target));
            }
            _ => {}
        }
    }

    let canonical_root = fs::canonicalize(root)
        .map_err(|e| format!("Workspace inválido: {}", e))?;
    let candidate = canonical_root.join(rel);

    if candidate.exists() {
        let canonical_target = fs::canonicalize(&candidate)
            .map_err(|e| format!("Falha ao resolver caminho: {}", e))?;
        if !canonical_target.starts_with(&canonical_root) {
            return Err(format!("Path traversal bloqueado: {}", relative_target));
        }
        Ok(canonical_target)
    } else {
        let mut ancestor = candidate.parent();
        while let Some(p) = ancestor {
            if p.exists() {
                let canonical_anc = fs::canonicalize(p)
                    .map_err(|e| format!("Falha ao resolver ancestral: {}", e))?;
                if !canonical_anc.starts_with(&canonical_root) {
                    return Err(format!("Path traversal bloqueado: {}", relative_target));
                }
                return Ok(candidate);
            }
            ancestor = p.parent();
        }
        Err("Diretório ancestral inexistente".to_string())
    }
}

#[tauri::command]
pub fn rollback_file_changes(folder_path: String, file_path: String) -> Result<(), String> {
    let root = Path::new(&folder_path);
    if !root.exists() || !root.is_dir() {
        return Err(format!("Diretório inválido: {}", folder_path));
    }

    validate_path_in_workspace(root, &file_path)?;
    let target = root.join(&file_path);

    // Caminhos relativos à raiz do repositório, que pode estar acima da pasta aberta
    let top = PathBuf::from(run_git(root, &["rev-parse", "--show-toplevel"])?.trim_end());
    let rel = format!("{}{}", git_prefix_for_folder(root), file_path.replace('\\', "/"));

    if is_in_last_commit(&top, &rel)? {
        run_git(&top, &["checkout", "HEAD", "--", &rel])?;
        return Ok(());
    }

    match find_status_entry(&top, &rel)? {
        Some((_, Some(old_rel))) => rollback_rename(&top, &rel, &old_rel),
        Some((code, None)) if code == "??" || (code.starts_with('A') && code != "AU" && code != "AA") => {
            if target.is_dir() {
                return Err(format!("\"{}\" é uma pasta e não pode ser revertida", file_path));
            }
            if code != "??" {
                run_git(&top, &["rm", "-q", "-f", "--cached", "--", &rel])?;
            }
            if fs::symlink_metadata(&target).is_ok() {
                fs::remove_file(&target).map_err(|e| format!("Erro ao remover arquivo: {}", e))?;
            }
            Ok(())
        }
        Some((code, None)) => Err(format!("\"{}\" está em um estado do git que o Veu não reverte ({})", file_path, code)),
        None => Err(format!("O git não lista alterações em \"{}\"", file_path)),
    }
}

/// Executa o git sem interpretar caminhos como padrões. A falha traz a mensagem do próprio git.
fn run_git(dir: &Path, args: &[&str]) -> Result<String, String> {
    let out = new_git_command(dir)
        .arg("--literal-pathspecs")
        .args(args)
        .output()
        .map_err(|e| format!("Não foi possível executar o git: {}", e))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

/// Falso só quando o git confirma a ausência: a dúvida é erro, porque a ausência autoriza apagar.
fn is_in_last_commit(top: &Path, rel: &str) -> Result<bool, String> {
    if run_git(top, &["rev-parse", "--verify", "-q", "HEAD"]).is_ok() {
        return Ok(!run_git(top, &["ls-tree", "-z", "HEAD", "--", rel])?.is_empty());
    }
    let unreadable = || "Não foi possível ler o último commit do repositório".to_string();
    let branch = run_git(top, &["symbolic-ref", "-q", "HEAD"]).map_err(|_| unreadable())?;
    let refs = new_git_command(top)
        .args(["for-each-ref", branch.trim()])
        .output()
        .map_err(|_| unreadable())?;
    // Um ramo sem commit não aparece; uma referência corrompida aparece no stderr
    if refs.status.success() && refs.stdout.is_empty() && refs.stderr.is_empty() {
        Ok(false)
    } else {
        Err(unreadable())
    }
}

/// Código de duas letras de `rel` no `git status` e, se renomeado, o caminho antigo.
fn find_status_entry(top: &Path, rel: &str) -> Result<Option<(String, Option<String>)>, String> {
    let output = run_git(
        top,
        &["-c", "status.renames=true", "status", "--porcelain", "-z", "-uall"],
    )?;
    let mut fields = output.split('\0');
    while let Some(entry) = fields.next() {
        let (Some(code), Some(path)) = (entry.get(..2), entry.get(3..)) else {
            continue;
        };
        let renamed = code.contains('R');
        let old = if renamed || code.contains('C') { fields.next() } else { None };
        if path == rel {
            return Ok(Some((code.to_string(), old.filter(|_| renamed).map(str::to_string))));
        }
    }
    Ok(None)
}

/// Traz de volta o nome antigo antes de remover o novo, para nunca faltar o conteúdo no disco.
fn rollback_rename(top: &Path, rel: &str, old_rel: &str) -> Result<(), String> {
    let (new, old) = (top.join(rel), top.join(old_rel));
    let old_exists = fs::symlink_metadata(&old).is_ok();
    let same_item = matches!((old.canonicalize(), new.canonicalize()), (Ok(a), Ok(b)) if a == b);
    if old_exists && !same_item {
        return Err(format!("Já existe outro arquivo com o nome antigo, \"{}\"", display_name(&old)));
    }
    if same_item {
        run_git(top, &["mv", "-f", "--", rel, old_rel])?;
        run_git(top, &["checkout", "HEAD", "--", old_rel])?;
    } else {
        run_git(top, &["checkout", "HEAD", "--", old_rel])?;
        run_git(top, &["rm", "-q", "-f", "--", rel])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_empty_path_rejected() {
        let res = validate_safe_deletion_path("");
        assert!(res.is_err());
        assert_eq!(res.unwrap_err(), "Caminho não pode ser vazio");
    }

    #[test]
    fn test_whitespace_path_rejected() {
        let res = validate_safe_deletion_path("   ");
        assert!(res.is_err());
        assert_eq!(res.unwrap_err(), "Caminho não pode ser vazio");
    }

    #[test]
    fn test_nonexistent_path_rejected() {
        let res = validate_safe_deletion_path("Z:\\path_that_does_not_exist_xyz123");
        assert!(res.is_err());
        assert_eq!(res.unwrap_err(), "Caminho não existe");
    }

    #[test]
    #[cfg(windows)]
    fn test_root_drive_rejected() {
        let res = validate_safe_deletion_path("C:\\");
        assert!(res.is_err());
        assert!(res.unwrap_err().contains("Não é permitido excluir a raiz"));
    }

    #[test]
    fn test_dir_tree_sorts_case_insensitively_and_dirs_first() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let test_dir = std::env::temp_dir().join(format!("veu_md_sort_test_{}", unique));
        fs::create_dir_all(test_dir.join("zeta_dir")).unwrap();
        fs::write(test_dir.join("b.md"), "b").unwrap();
        fs::write(test_dir.join("A.md"), "a").unwrap();

        let tree = tauri::async_runtime::block_on(read_dir_tree(
            test_dir.to_string_lossy().to_string(),
        ))
        .expect("read_dir_tree should succeed");
        let names: Vec<&str> = tree.iter().map(|n| n.name.as_str()).collect();
        assert_eq!(names, vec!["zeta_dir", "A.md", "b.md"]);

        let _ = fs::remove_dir_all(&test_dir);
    }

    #[test]
    fn test_search_finds_nested_match_and_respects_limit() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let test_dir = std::env::temp_dir().join(format!("veu_md_search_test_{}", unique));
        fs::create_dir_all(test_dir.join("sub")).unwrap();
        fs::write(test_dir.join("top.md"), "alpha here").unwrap();
        fs::write(test_dir.join("sub").join("note.md"), "nothing\nbeta alpha end").unwrap();

        let dir_str = test_dir.to_string_lossy().to_string();
        let all = tauri::async_runtime::block_on(search_in_files(
            dir_str.clone(),
            "alpha".to_string(),
            None,
            None,
            None,
        ))
        .expect("search should succeed");
        assert_eq!(all.len(), 2);
        let nested = all.iter().find(|m| m.file_name == "note.md").unwrap();
        assert_eq!(nested.line_number, 2);
        assert_eq!(nested.relative_path, "sub/note.md");

        let one = tauri::async_runtime::block_on(search_in_files(
            dir_str,
            "alpha".to_string(),
            None,
            None,
            Some(1),
        ))
        .expect("search should succeed");
        assert_eq!(one.len(), 1);

        let _ = fs::remove_dir_all(&test_dir);
    }

    #[test]
    fn test_git_prefix_walk_up_finds_dot_git() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let repo = std::env::temp_dir().join(format!("veu_md_prefix_test_{}", unique));
        fs::create_dir_all(repo.join(".git")).unwrap();
        let nested = repo.join("docs").join("sub");
        fs::create_dir_all(&nested).unwrap();
        assert_eq!(git_prefix_for_folder(&nested), "docs/sub/");
        assert_eq!(git_prefix_for_folder(&repo), "");

        let outside = std::env::temp_dir().join(format!("veu_md_norepo_test_{}", unique));
        fs::create_dir_all(&outside).unwrap();
        assert_eq!(git_prefix_for_folder(&outside), "");

        let _ = fs::remove_dir_all(&repo);
        let _ = fs::remove_dir_all(&outside);
    }

    #[test]
    fn test_search_empty_query() {
        let temp = std::env::temp_dir();
        let res = tauri::async_runtime::block_on(search_in_files(
            temp.to_string_lossy().to_string(),
            "   ".to_string(),
            None,
            None,
            None,
        ));
        assert!(res.is_ok());
        assert!(res.unwrap().is_empty());
    }

    #[test]
    fn test_rollback_rejects_path_traversal() {
        let temp = std::env::temp_dir();
        let res_parent = rollback_file_changes(
            temp.to_string_lossy().to_string(),
            "../outside.txt".to_string(),
        );
        assert!(res_parent.is_err());

        let res_nested = rollback_file_changes(
            temp.to_string_lossy().to_string(),
            "sub/../../escape.txt".to_string(),
        );
        assert!(res_nested.is_err());

        let res_abs = rollback_file_changes(
            temp.to_string_lossy().to_string(),
            "/etc/passwd".to_string(),
        );
        assert!(res_abs.is_err());
    }

    #[test]
    fn test_async_fs_and_diff_commands() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let test_dir = std::env::temp_dir().join(format!("veu_md_async_test_{}", unique));
        fs::create_dir_all(&test_dir).unwrap();
        let sample_file = test_dir.join("hello.md");
        fs::write(&sample_file, "# Hello").unwrap();

        let tree = tauri::async_runtime::block_on(read_dir_tree(
            test_dir.to_string_lossy().to_string(),
        ))
        .expect("read_dir_tree should succeed on temp dir");
        assert!(tree.iter().any(|n| n.name == "hello.md"));

        let diff = tauri::async_runtime::block_on(get_workspace_diff(
            test_dir.to_string_lossy().to_string(),
        ))
        .expect("get_workspace_diff should succeed cleanly");
        assert!(diff.is_empty());

        let _ = fs::remove_dir_all(&test_dir);
    }

    /// Pasta temporária exclusiva do teste, removida no fim.
    struct TestDir(PathBuf);

    impl TestDir {
        fn new(label: &str) -> Self {
            let unique = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let dir = std::env::temp_dir().join(format!("veu_md_{}_{}", label, unique));
            fs::create_dir_all(&dir).unwrap();
            TestDir(dir)
        }

        fn path(&self, rel: &str) -> String {
            self.0.join(rel).to_string_lossy().to_string()
        }

        fn names(&self) -> Vec<String> {
            let mut names: Vec<String> = fs::read_dir(&self.0)
                .unwrap()
                .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
                .collect();
            names.sort();
            names
        }
    }

    impl Drop for TestDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[cfg(windows)]
    #[test]
    fn safe_08_move_returns_the_path_as_the_caller_writes_it() {
        println!("SAFE-08 SAFE-09 mover devolve o caminho na mesma escrita da pasta de destino");
        let dir = TestDir::new("move_spelling");
        fs::create_dir_all(dir.path("real/pasta")).unwrap();
        fs::write(dir.path("real/a.md"), "a").unwrap();
        let link = dir.path("atalho");
        let made = std::process::Command::new("cmd")
            .args(["/c", "mklink", "/J", &link, &dir.path("real")])
            .output()
            .unwrap();
        assert!(made.status.success());
        let moved = move_entry(format!("{link}\\a.md"), format!("{link}\\pasta")).unwrap();
        assert_eq!(moved, format!("{link}\\pasta\\a.md"));
        assert_eq!(fs::read_to_string(dir.path("real/pasta/a.md")).unwrap(), "a");
    }

    #[test]
    fn safe_14_rename_refuses_name_of_another_item() {
        println!("SAFE-14 renomear recusa um nome que já pertence a outro arquivo ou pasta");
        let dir = TestDir::new("safe14");
        fs::write(dir.path("a.md"), "texto a").unwrap();
        fs::write(dir.path("b.md"), "texto b").unwrap();
        fs::create_dir(dir.path("pasta")).unwrap();
        fs::create_dir(dir.path("vazia")).unwrap();

        for (old, taken) in [("a.md", "b.md"), ("a.md", "pasta"), ("vazia", "pasta"), ("vazia", "b.md")] {
            let err = rename_entry(dir.path(old), dir.path(taken)).unwrap_err();
            assert!(err.contains(&format!("\"{}\"", taken)), "o erro deve citar {}: {}", taken, err);
        }

        assert_eq!(dir.names(), vec!["a.md", "b.md", "pasta", "vazia"]);
        assert_eq!(fs::read_to_string(dir.path("a.md")).unwrap(), "texto a");
        assert_eq!(fs::read_to_string(dir.path("b.md")).unwrap(), "texto b");
    }

    #[test]
    fn safe_15_rename_changes_only_letter_case() {
        println!("SAFE-15 renomear conclui a troca só de maiúsculas e minúsculas");
        let dir = TestDir::new("safe15");
        fs::write(dir.path("notas.md"), "texto").unwrap();
        fs::create_dir(dir.path("pasta")).unwrap();

        rename_entry(dir.path("notas.md"), dir.path("Notas.MD")).unwrap();
        rename_entry(dir.path("pasta"), dir.path("PASTA")).unwrap();

        assert_eq!(dir.names(), vec!["Notas.MD", "PASTA"]);
        assert_eq!(fs::read_to_string(dir.path("Notas.MD")).unwrap(), "texto");
    }

    #[test]
    fn safe_16_create_refuses_existing_file() {
        println!("SAFE-16 criar um documento recusa um nome que já existe");
        let dir = TestDir::new("safe16");
        fs::write(dir.path("ata.md"), "original").unwrap();

        let err = write_text_to_disk(&dir.path("ata.md"), "modelo", true, None).unwrap_err();
        assert!(err.contains("\"ata.md\""), "o erro deve citar o nome: {}", err);
        assert_eq!(fs::read_to_string(dir.path("ata.md")).unwrap(), "original");

        write_text_to_disk(&dir.path("nova.md"), "modelo", true, None).unwrap();
        assert_eq!(fs::read_to_string(dir.path("nova.md")).unwrap(), "modelo");
    }

    #[test]
    fn safe_17_read_refuses_invalid_utf8() {
        println!("SAFE-17 ler um arquivo que não é UTF-8 é um erro, não um texto com perda");
        let dir = TestDir::new("safe17");
        fs::write(dir.path("latin.md"), b"caf\xe9").unwrap();
        fs::write(dir.path("utf8.md"), "café").unwrap();
        let err = read_text_file(dir.path("latin.md")).unwrap_err();
        assert!(err.starts_with("NOT_UTF8:"), "erro inesperado: {}", err);
        assert_eq!(read_text_file(dir.path("utf8.md")).unwrap(), "café");
    }

    #[test]
    fn safe_18_write_keeps_bytes_of_invalid_utf8_file() {
        println!("SAFE-18 gravar sobre um arquivo que não é UTF-8 é recusado e mantém os bytes");
        let dir = TestDir::new("safe18");
        fs::write(dir.path("nota.md"), "café").unwrap();
        write_text_to_disk(&dir.path("nota.md"), "café 2", false, None).unwrap();
        // Outro programa regrava em Latin-1 com a aba já aberta
        fs::write(dir.path("nota.md"), b"caf\xe9").unwrap();
        let err = write_text_to_disk(&dir.path("nota.md"), "café 3", false, None).unwrap_err();
        assert!(err.contains("\"nota.md\""), "o erro deve citar o nome: {}", err);
        assert_eq!(fs::read(dir.path("nota.md")).unwrap(), b"caf\xe9");
    }

    #[test]
    fn safe_19_write_refuses_file_changed_on_disk() {
        println!("SAFE-19 gravar com o texto esperado é recusado quando o disco mudou");
        let dir = TestDir::new("safe19");
        let path = dir.path("nota.md");
        fs::write(&path, "outro programa").unwrap();
        let err = write_text_to_disk(&path, "meu", false, Some("lido")).unwrap_err();
        assert!(err.starts_with("CHANGED_ON_DISK:"), "erro inesperado: {}", err);
        assert_eq!(fs::read_to_string(&path).unwrap(), "outro programa");

        // Disco igual ao esperado, igual ao que será gravado, ou sem o arquivo: nada a perder
        write_text_to_disk(&path, "meu", false, Some("outro programa")).unwrap();
        write_text_to_disk(&path, "meu", false, Some("lido")).unwrap();
        fs::remove_file(&path).unwrap();
        write_text_to_disk(&path, "meu 2", false, Some("meu")).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "meu 2");
    }

    /// Repositório com `r.md` ("v1") e `sub/s.md` ("s1") no último commit.
    fn test_repo(label: &str) -> TestDir {
        let dir = TestDir::new(label);
        fs::create_dir(dir.path("sub")).unwrap();
        fs::write(dir.path("r.md"), "v1").unwrap();
        fs::write(dir.path("sub/s.md"), "s1").unwrap();
        git(&dir, &["init", "-q"]);
        git(&dir, &["config", "core.autocrlf", "false"]);
        git(&dir, &["add", "."]);
        git(&dir, &["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "base"]);
        dir
    }

    fn git(dir: &TestDir, args: &[&str]) -> String {
        let out = new_git_command(&dir.0).args(args).output().unwrap();
        assert!(out.status.success(), "git {:?}: {}", args, String::from_utf8_lossy(&out.stderr));
        String::from_utf8_lossy(&out.stdout).to_string()
    }

    fn revert(dir: &TestDir, folder: &str, file: &str) -> Result<(), String> {
        rollback_file_changes(dir.path(folder), file.to_string())
    }

    fn read(dir: &TestDir, rel: &str) -> String {
        fs::read_to_string(dir.path(rel)).unwrap()
    }

    #[test]
    fn safe_10_failed_rollback_keeps_the_file() {
        println!("SAFE-10 reversão que falha ou não confirma a ausência mantém o arquivo");
        // Outro processo do git segura o índice
        let dir = test_repo("safe10_lock");
        fs::write(dir.path("r.md"), "editado").unwrap();
        fs::write(dir.path("novo.md"), "novo").unwrap();
        git(&dir, &["add", "novo.md"]);
        fs::write(dir.path(".git/index.lock"), "").unwrap();
        assert!(revert(&dir, "", "r.md").is_err());
        assert!(revert(&dir, "", "novo.md").is_err());
        assert_eq!(read(&dir, "r.md"), "editado");
        assert_eq!(read(&dir, "novo.md"), "novo");

        // O último commit não pode ser lido
        let dir = test_repo("safe10_head");
        fs::write(dir.path("r.md"), "editado").unwrap();
        let branch = git(&dir, &["symbolic-ref", "HEAD"]);
        fs::write(dir.path(&format!(".git/{}", branch.trim())), "lixo").unwrap();
        assert!(revert(&dir, "", "r.md").is_err());
        assert_eq!(read(&dir, "r.md"), "editado");

        // Pasta sem git, arquivo ignorado e arquivo sem mudança nenhuma a desfazer
        let dir = TestDir::new("safe10_nogit");
        fs::write(dir.path("r.md"), "texto").unwrap();
        assert!(revert(&dir, "", "r.md").is_err());
        assert_eq!(read(&dir, "r.md"), "texto");
        let dir = test_repo("safe10_ignored");
        fs::write(dir.path(".gitignore"), "segredo.md").unwrap();
        fs::write(dir.path("segredo.md"), "texto").unwrap();
        assert!(revert(&dir, "", "segredo.md").is_err());
        assert_eq!(read(&dir, "segredo.md"), "texto");
        assert!(revert(&dir, "", "nao-existe.md").is_err());
    }

    #[test]
    fn safe_11_rollback_error_carries_git_message() {
        println!("SAFE-11 o erro da reversão traz a mensagem do git");
        let dir = test_repo("safe11");
        fs::write(dir.path("r.md"), "editado").unwrap();
        fs::write(dir.path(".git/index.lock"), "").unwrap();
        let err = revert(&dir, "", "r.md").unwrap_err();
        assert!(err.contains("index.lock"), "mensagem do git ausente: {}", err);
    }

    #[test]
    fn safe_12_rollback_removes_untracked_and_added() {
        println!("SAFE-12 reverter remove o arquivo não rastreado ou recém-adicionado");
        let dir = test_repo("safe12");
        fs::write(dir.path("solto.md"), "x").unwrap();
        fs::write(dir.path("add.md"), "x").unwrap();
        fs::write(dir.path("sub/add2.md"), "x").unwrap();
        fs::write(dir.path("sub/[s].md"), "x").unwrap();
        git(&dir, &["add", "add.md", "sub/add2.md"]);
        fs::write(dir.path("add.md"), "x editado").unwrap();

        revert(&dir, "", "solto.md").unwrap();
        revert(&dir, "", "add.md").unwrap();
        // Projeto aberto em uma subpasta do repositório; `[s].md` não é um padrão que casa `s.md`
        revert(&dir, "sub", "add2.md").unwrap();
        revert(&dir, "sub", "[s].md").unwrap();
        assert_eq!(git(&dir, &["status", "--porcelain", "-uall"]), "");
        assert_eq!(read(&dir, "sub/s.md"), "s1");

        // Repositório ainda sem commit
        let dir = TestDir::new("safe12_unborn");
        git(&dir, &["init", "-q"]);
        fs::write(dir.path("a.md"), "x").unwrap();
        git(&dir, &["add", "a.md"]);
        revert(&dir, "", "a.md").unwrap();
        assert!(!Path::new(&dir.path("a.md")).exists());
    }

    #[test]
    fn safe_13_rollback_restores_renamed_file() {
        println!("SAFE-13 reverter um arquivo renomeado restaura nome e conteúdo do último commit");
        let dir = test_repo("safe13");
        git(&dir, &["mv", "r.md", "novo.md"]);
        revert(&dir, "", "novo.md").unwrap();
        assert_eq!(read(&dir, "r.md"), "v1");
        assert_eq!(git(&dir, &["status", "--porcelain", "-uall"]), "");

        // Só a caixa do nome, em um projeto aberto na subpasta
        git(&dir, &["mv", "sub/s.md", "sub/S.md"]);
        revert(&dir, "sub", "S.md").unwrap();
        assert_eq!(read(&dir, "sub/s.md"), "s1");
        assert_eq!(git(&dir, &["status", "--porcelain", "-uall"]), "");
        let names: Vec<_> = fs::read_dir(dir.path("sub")).unwrap().map(|e| e.unwrap().file_name()).collect();
        assert_eq!(names, vec!["s.md"]);

        // O nome antigo já é de outro arquivo: nada é tocado
        git(&dir, &["mv", "r.md", "novo.md"]);
        fs::write(dir.path("r.md"), "outro").unwrap();
        let err = revert(&dir, "", "novo.md").unwrap_err();
        assert!(err.contains("\"r.md\""), "o erro deve citar o nome antigo: {}", err);
        assert_eq!(read(&dir, "r.md"), "outro");
        assert_eq!(read(&dir, "novo.md"), "v1");
    }

    #[test]
    fn test_rollback_restores_modified_and_deleted_files() {
        let dir = test_repo("rollback_ok");
        fs::write(dir.path("r.md"), "editado").unwrap();
        fs::remove_file(dir.path("sub/s.md")).unwrap();
        revert(&dir, "", "r.md").unwrap();
        revert(&dir, "sub", "s.md").unwrap();
        assert_eq!(read(&dir, "r.md"), "v1");
        assert_eq!(read(&dir, "sub/s.md"), "s1");
    }

    #[test]
    fn test_fs_commands_reject_parent_traversal() {
        assert!(read_text_file("foo/../secret.txt".to_string()).is_err());
        assert!(create_entry("foo/../evil.md".to_string(), false).is_err());
        assert!(rename_entry("a.md".to_string(), "../b.md".to_string()).is_err());
        assert!(validate_safe_deletion_path("foo/../bar.md").is_err());
    }

    #[test]
    fn test_git_status_and_unified_diff_split() {
        assert_eq!(
            parse_porcelain_line(" M src/App.svelte"),
            Some(("src/App.svelte".to_string(), "modified".to_string(), false))
        );
        assert_eq!(
            parse_porcelain_line("M  src/App.svelte"),
            Some(("src/App.svelte".to_string(), "modified".to_string(), true))
        );
        assert_eq!(
            parse_porcelain_line("A  docs/novo.md"),
            Some(("docs/novo.md".to_string(), "added".to_string(), true))
        );
        assert_eq!(
            parse_porcelain_line("?? notes/idea.md"),
            Some(("notes/idea.md".to_string(), "untracked".to_string(), false))
        );

        let sample_diff = "\
diff --git a/src/a.md b/src/a.md
index 111..222 100644
--- a/src/a.md
+++ b/src/a.md
@@ -1 +1 @@
-old
+new
diff --git a/src/b.md b/src/b.md
index 333..444 100644
--- a/src/b.md
+++ b/src/b.md
@@ -1 +1 @@
-foo
+bar
";
        let chunks = split_unified_diff_by_file(sample_diff);
        assert_eq!(chunks.len(), 2);
        assert!(chunks.get("src/a.md").unwrap().contains("+new"));
        assert!(chunks.get("src/b.md").unwrap().contains("+bar"));
    }
}
