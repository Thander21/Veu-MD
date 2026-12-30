/**
 * Inicia o exe de release com um perfil WebView2 próprio e conversa com a página
 * pelo protocolo de depuração. Não toca no perfil nem na instância do usuário.
 */
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Com o Veu aberto pela pasta do repositório o build não substitui o exe: `CARGO_TARGET_DIR` usa outra
const TARGET = process.env.CARGO_TARGET_DIR ?? path.join(ROOT, 'src-tauri', 'target');
const EXE = path.join(TARGET, 'release', 'veu-md.exe');

/** @param {number} ms */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @template T
 * @param {() => Promise<T>} probe
 * @param {string} what
 * @param {number} [timeoutMs]
 * @returns {Promise<NonNullable<T>>}
 */
export async function waitFor(probe, what, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await probe();
    if (value) return value;
    await sleep(100);
  }
  throw new Error(`Tempo esgotado esperando: ${what}`);
}

/** @returns {Promise<number>} */
async function freePort() {
  const server = net.createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = /** @type {net.AddressInfo} */ (server.address());
  server.close();
  return port;
}

export function createProfile() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'veu-live-'));
}

/** @param {string} profile Pasta criada por `createProfile`. */
export function removeProfile(profile) {
  // O WebView2 solta os arquivos um pouco depois de o processo terminar
  for (let attempt = 1; ; attempt++) {
    try {
      return fs.rmSync(profile, { recursive: true, force: true });
    } catch (err) {
      if (attempt === 40) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}

/** @param {string} profile */
export async function startVeu(profile) {
  const port = await freePort();
  const child = spawn(EXE, [], {
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`
    },
    stdio: 'ignore'
  });
  await once(child, 'spawn');
  const pid = /** @type {number} */ (child.pid);
  const startedAt = Date.now();
  const exited = once(child, 'exit');

  async function stop() {
    if (child.exitCode === null) {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
      await exited;
    }
  }

  async function connect() {
    const target = await waitFor(async () => {
      try {
        const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        return targets.find((/** @type {{ type: string }} */ t) => t.type === 'page');
      } catch {
        return null;
      }
    }, 'a página do Veu');
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
    });
    /** @type {Map<number, (message: any) => void>} */
    const pending = new Map();
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data));
      pending.get(message.id)?.(message);
      pending.delete(message.id);
    };
    socket.onclose = () => {
      for (const reply of pending.values()) reply({ error: 'a janela do Veu foi fechada durante a prova' });
      pending.clear();
    };
    let lastId = 0;

    /**
     * Avalia uma expressão na página e devolve o valor, esperando promessas.
     * @param {string} expression
     * @returns {Promise<any>}
     */
    return async function evaluate(expression) {
      if (socket.readyState !== WebSocket.OPEN) throw new Error('a janela do Veu foi fechada durante a prova');
      const id = ++lastId;
      const reply = await new Promise((resolve) => {
        pending.set(id, resolve);
        socket.send(
          JSON.stringify({
            id,
            method: 'Runtime.evaluate',
            params: { expression, awaitPromise: true, returnByValue: true }
          })
        );
      });
      const failure = reply.error ?? reply.result.exceptionDetails;
      if (failure) throw new Error(`${expression.slice(0, 80)}: ${JSON.stringify(failure).slice(0, 300)}`);
      return reply.result.result.value;
    };
  }

  return { pid, startedAt, connect, stop };
}

/**
 * Processos do sistema: pid, pai, papel e memória privada em bytes. O papel é o nome do
 * executável, ou a função do processo no WebView2 (`renderer`, `gpu-process`, `browser`…).
 * @returns {Array<{ pid: number, parent: number, role: string, privateBytes: number }>}
 */
function listProcesses() {
  const script =
    '$mem = @{}; Get-CimInstance Win32_PerfRawData_PerfProc_Process | ForEach-Object { $mem[[uint32]$_.IDProcess] = $_.WorkingSetPrivate }; ' +
    'Get-CimInstance Win32_Process | ForEach-Object { ' +
    '$role = $_.Name; if ($role -eq "msedgewebview2.exe") { $role = if ($_.CommandLine -match "--utility-sub-type=([\\w.]+)") { $Matches[1] } ' +
    'elseif ($_.CommandLine -match "--type=([\\w-]+)") { $Matches[1] } else { "browser" } }; ' +
    '"$($_.ProcessId)|$($_.ParentProcessId)|$([long]$mem[$_.ProcessId])|$role" }';
  const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8' });
  return out
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      const [pid, parent, privateBytes, role] = line.split('|');
      return { pid: Number(pid), parent: Number(parent), privateBytes: Number(privateBytes), role };
    });
}

/**
 * O processo e todos os seus descendentes.
 * @param {number} pid
 */
export function processTree(pid) {
  const all = listProcesses();
  const tree = all.filter((p) => p.pid === pid);
  for (const node of tree) {
    tree.push(...all.filter((p) => p.parent === node.pid && !tree.includes(p)));
  }
  return tree;
}
