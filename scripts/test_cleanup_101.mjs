import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const read = (p) => fs.readFileSync(path.join(rootDir, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(rootDir, p));

export async function run() {
  // CLN-01: no plugin-fs/plugin-shell JS wrappers, grants or Rust registration (dialog intact)
  const pkg = JSON.parse(read('package.json'));
  assert.ok(!pkg.dependencies['@tauri-apps/plugin-fs'], 'package.json must not depend on plugin-fs');
  assert.ok(!pkg.dependencies['@tauri-apps/plugin-shell'], 'package.json must not depend on plugin-shell');
  assert.ok(pkg.dependencies['@tauri-apps/plugin-dialog'], 'package.json must keep plugin-dialog');
  const caps = read('src-tauri/capabilities/default.json');
  assert.ok(!caps.includes('shell:default'), 'capabilities must not grant shell:default');
  assert.ok(!caps.includes('"fs:default"') && !caps.includes("'fs:default'"), 'capabilities must not grant fs:default');
  assert.ok(caps.includes('dialog:default'), 'capabilities must keep dialog:default');
  const libRs = read('src-tauri/src/lib.rs');
  assert.ok(!libRs.includes('tauri_plugin_shell::init()'), 'lib.rs must not register plugin-shell');
  assert.ok(!libRs.includes('tauri_plugin_fs::init()'), 'lib.rs must not register plugin-fs');
  assert.ok(libRs.includes('tauri_plugin_dialog::init()'), 'lib.rs must keep plugin-dialog');
  console.log('✓ CLN-01: shell/fs plugins unwired on JS, grants and Rust sides');

  // CLN-03: no serde_json, dirs or uuid direct cargo deps
  const cargoToml = read('src-tauri/Cargo.toml');
  assert.ok(!/^serde_json\s*=/m.test(cargoToml), 'Cargo.toml must not depend on serde_json');
  assert.ok(!/^dirs\s*=/m.test(cargoToml), 'Cargo.toml must not depend on dirs');
  assert.ok(!/^uuid\s*=/m.test(cargoToml), 'Cargo.toml must not depend on uuid');
  console.log('✓ CLN-03: serde_json, dirs and uuid removed from Cargo.toml');

  // CLN-04: tool_path module gone
  assert.ok(!exists('src-tauri/src/utils/tool_path.rs'), 'tool_path.rs must not exist');
  assert.ok(!read('src-tauri/src/utils/mod.rs').includes('tool_path'), 'utils/mod.rs must not declare tool_path');
  console.log('✓ CLN-04: tool_path module deleted');

  // CLN-09: no ai_processes map or write-only current_path
  const stateRs = read('src-tauri/src/state.rs');
  assert.ok(!stateRs.includes('ai_processes'), 'state.rs must not declare ai_processes');
  assert.ok(!stateRs.includes('current_path'), 'state.rs must not declare current_path');
  assert.ok(!read('src-tauri/src/commands/watcher_cmd.rs').includes('current_path'), 'watcher_cmd.rs must not write current_path');
  console.log('✓ CLN-09: ai_processes and current_path removed');

  // CLN-14: standing gate green (reached only when every assert above passed)
  console.log('✓ CLN-14: cleanup slice gates green');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
