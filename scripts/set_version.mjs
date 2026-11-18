import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const newVersion = process.argv[2];
if (!newVersion) {
  console.error('Uso: npm run set-version <versao> (ex: npm run set-version 0.4.1)');
  process.exit(1);
}

const root = process.cwd();

// 1. package.json
const pkgPath = join(root, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
pkg.version = newVersion;
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
console.log(`✓ package.json atualizado para ${newVersion}`);

// 2. tauri.conf.json
const tauriConfPath = join(root, 'src-tauri', 'tauri.conf.json');
const tauriConf = JSON.parse(readFileSync(tauriConfPath, 'utf8'));
tauriConf.version = newVersion;
writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + '\n', 'utf8');
console.log(`✓ tauri.conf.json atualizado para ${newVersion}`);

// 3. Cargo.toml
const cargoPath = join(root, 'src-tauri', 'Cargo.toml');
let cargoContent = readFileSync(cargoPath, 'utf8');
cargoContent = cargoContent.replace(/^version\s*=\s*"[^"]+"/m, `version = "${newVersion}"`);
writeFileSync(cargoPath, cargoContent, 'utf8');
console.log(`✓ Cargo.toml atualizado para ${newVersion}`);

console.log(`\n🎉 Versão ${newVersion} sincronizada com sucesso em todos os manifestos!`);

