//! Quem está ligado ao console de um shell, isto é, quem termina quando o terminal é encerrado.
//! Procurar filhos pelo pid perderia o que segue rodando depois que um processo intermediário
//! termina, e um Job Object não alcança o que o PowerShell da Microsoft Store inicia.
//!
//! Só se lê a lista de um console estando ligado a ele, e aí um Ctrl+C no terminal chegaria ao
//! Veu. Por isso quem se liga é uma cópia curta do próprio exe, que responde pelo código de saída.

const HELPER_FLAG: &str = "--console-has-others";
const ALONE: i32 = 10;
const HAS_OTHERS: i32 = 11;
const UNKNOWN: i32 = 12;

/// Responde e encerra quando o exe foi iniciado como auxiliar de `has_others`.
pub fn run_helper_if_requested() {
    let mut args = std::env::args().skip(1);
    if args.next().as_deref() != Some(HELPER_FLAG) {
        return;
    }
    let shell = args.next().and_then(|pid| pid.parse().ok());
    std::process::exit(match shell.and_then(attached_besides) {
        Some(0) => ALONE,
        Some(_) => HAS_OTHERS,
        None => UNKNOWN,
    });
}

/// Se há processos no console do shell além dele. `None` quando não foi possível saber.
#[cfg(windows)]
pub fn has_others(shell: u32) -> Option<bool> {
    use std::os::windows::process::CommandExt;
    const DETACHED_PROCESS: u32 = 0x8;
    let status = std::process::Command::new(std::env::current_exe().ok()?)
        .args([HELPER_FLAG, &shell.to_string()])
        .creation_flags(DETACHED_PROCESS)
        .status()
        .ok()?;
    match status.code() {
        Some(ALONE) => Some(false),
        Some(HAS_OTHERS) => Some(true),
        _ => None,
    }
}

#[cfg(not(windows))]
pub fn has_others(_shell: u32) -> Option<bool> {
    None
}

/// Liga este processo ao console do shell e conta os outros, sem o shell e sem este processo.
#[cfg(windows)]
fn attached_besides(shell: u32) -> Option<usize> {
    #[link(name = "kernel32")]
    extern "system" {
        fn FreeConsole() -> i32;
        fn AttachConsole(process_id: u32) -> i32;
        fn GetConsoleProcessList(list: *mut u32, capacity: u32) -> u32;
    }
    let mut pids = [0u32; 256];
    // SAFETY: a lista é escrita em `pids`, com a capacidade informada; além dela, a função só
    // devolve o total.
    let total = unsafe {
        // Um processo só se liga a um console se não estiver em outro
        FreeConsole();
        if AttachConsole(shell) == 0 {
            return None;
        }
        GetConsoleProcessList(pids.as_mut_ptr(), pids.len() as u32) as usize
    };
    if total > pids.len() {
        return Some(total);
    }
    let attached = &pids[..total];
    if !attached.contains(&shell) {
        return None;
    }
    let own = std::process::id();
    Some(attached.iter().filter(|&&pid| pid != shell && pid != own).count())
}

#[cfg(not(windows))]
fn attached_besides(_shell: u32) -> Option<usize> {
    None
}
