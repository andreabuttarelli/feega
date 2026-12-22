import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AcpId } from '../src/host/ai/acp-agents.ts';
import { adapters, runNpm } from '../src/host/ai/adapters.ts';
import { smokeTest } from '../src/host/ai/adapter-smoke.ts';

const dir = mkdtempSync(join(tmpdir(), 'own-claude-live-'));
const store = adapters({ dir, node: { command: process.execPath, env: {} }, npm: runNpm, smoke: smokeTest });

console.log('ready before', store.ready(AcpId.Claude));
const started = Date.now();
await store.install(AcpId.Claude);
console.log('install ms', Date.now() - started);
console.log('ready after', store.ready(AcpId.Claude));
console.log('runtime', JSON.stringify(store.runtime(AcpId.Claude)));
console.log('launch env', JSON.stringify(store.launch(AcpId.Claude).env));
console.log('smoke on final launch', await smokeTest(store.launch(AcpId.Claude)));
console.log('DIR', dir);
