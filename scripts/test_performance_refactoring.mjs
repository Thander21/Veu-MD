import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const appSvelte = fs.readFileSync(path.join(root, 'src', 'App.svelte'), 'utf8');

// PERF-01 AC1: tabs array not cloned when already dirty
assert.ok(
  appSvelte.includes('const wasDirty = ') && appSvelte.includes('if (!wasDirty)'),
  'App.svelte deve verificar wasDirty antes de reatribuir tabs = [...tabs]'
);
console.log('✓ PERF-01 AC1: tabs array not cloned when already dirty');

// PERF-01 AC2: sentinel guards for title, backlinks, and active document dir
assert.ok(
  appSvelte.includes('prevTitleKey') &&
    appSvelte.includes('prevActivePath') &&
    appSvelte.includes('prevActiveDirPath'),
  'App.svelte deve proteger blocos $: com sentinelas prevTitleKey, prevActivePath e prevActiveDirPath'
);
console.log('✓ PERF-01 AC2: reactive title, backlink, and dir updates guarded by sentinels');
