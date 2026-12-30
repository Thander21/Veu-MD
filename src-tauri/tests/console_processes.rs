//! O auxiliar que diz se há programas no console de um shell, com o exe e um ConPTY de verdade.
#![cfg(windows)]

use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use std::io::Write;
use std::process::Command;
use std::time::{Duration, Instant};

fn console_has_others(pid: u32) -> Option<i32> {
    Command::new(env!("CARGO_BIN_EXE_veu-md"))
        .args(["--console-has-others", &pid.to_string()])
        .status()
        .unwrap()
        .code()
}

const ALONE: Option<i32> = Some(10);
const HAS_OTHERS: Option<i32> = Some(11);
const UNKNOWN: Option<i32> = Some(12);

#[test]
fn term_03_finds_child_processes() {
    let pty = native_pty_system().openpty(PtySize::default()).unwrap();
    let mut cmd = CommandBuilder::new("cmd.exe");
    cmd.arg("/d");
    let mut shell = pty.slave.spawn_command(cmd).unwrap();
    let pid = shell.process_id().unwrap();
    let mut output = pty.master.try_clone_reader().unwrap();
    std::thread::spawn(move || std::io::copy(&mut output, &mut std::io::sink()));
    let mut stdin = pty.master.take_writer().unwrap();
    // O ConPTY pergunta a posição do cursor antes de seguir; no app quem responde é o xterm
    stdin.write_all(b"\x1b[1;1R").unwrap();
    let becomes = |expected: Option<i32>| {
        let deadline = Instant::now() + Duration::from_secs(20);
        loop {
            let answer = console_has_others(pid);
            if answer == expected {
                break;
            }
            assert!(Instant::now() < deadline, "esperava {expected:?}, veio {answer:?}");
            std::thread::sleep(Duration::from_millis(50));
        }
    };
    becomes(ALONE);
    // O `cmd /c` intermediário termina logo, e o ping segue por uns 5 s sem pai vivo
    stdin.write_all(b"cmd /c start /b ping -n 6 127.0.0.1\r").unwrap();
    becomes(HAS_OTHERS);
    std::thread::sleep(Duration::from_millis(2_000));
    let orphan = console_has_others(pid);
    becomes(ALONE);
    shell.kill().unwrap();
    shell.wait().unwrap();
    assert_eq!(orphan, HAS_OTHERS);
    println!("TERM-03 TERM-04 um processo iniciado pelo shell é visto mesmo depois que o pai dele termina");
}

#[test]
fn term_04_a_shell_that_is_gone_is_unknown() {
    let mut gone = Command::new("cmd.exe").args(["/c", "exit"]).spawn().unwrap();
    gone.wait().unwrap();
    assert_eq!(console_has_others(gone.id()), UNKNOWN);
    println!("TERM-04 sem acesso ao console do shell a resposta é que não se sabe");
}
