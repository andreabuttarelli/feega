import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Platform } from '../src/host/platform.ts';
import { inspectSession } from '../src/host/session.ts';
import { SettingKey } from '../src/settings.ts';

process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const LAUNCHER = fileURLToPath(new URL('../dist/launcher/', import.meta.url));
const PICKED = 'site';
const PREFS = 'feegaInspect.prefs';

const other = createServer((_, reply) => reply.writeHead(200, { 'content-type': 'text/html' }).end('<h1>elsewhere</h1>'));
await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
const externalPort = (other.address() as { port: number }).port;

const workspace = mkdtempSync(join(tmpdir(), 'picked-app-'));
for (const name of [PICKED, 'docs']) {
  cpSync(SITE, join(workspace, name), { recursive: true });
  symlinkSync(MODULES, join(workspace, name, 'node_modules'));
}
mkdirSync(join(workspace, '.git'));

let shown: { url: string; route: string } | null = null;
const prefs = { flowsView: { externals: [`http://localhost:${externalPort}/`] } };
const platform = { version: '1', launcher: LAUNCHER, send: (m: { kind: string; url?: string; route?: string }) => { if (m.kind === 'app') { shown = { url: m.url!, route: m.route! }; } }, receive: () => undefined, settings: () => ({ [SettingKey.DevCommand]: '' }), stored: (key: string) => (key === PREFS ? prefs : undefined), store: async () => undefined, log: () => undefined, notify: () => undefined, warn: async () => false } as unknown as Platform;

const session = inspectSession(platform, workspace, PICKED);
await session.start();
assert.ok(shown, 'the preview was shown');

const home = await fetch(new URL('/', shown.url));
assert.equal(home.status, 200, 'the picked app home renders, not a 404');
assert.match(await home.text(), /Plan your launch/, 'the home page content is the app, not a not-found page');

const bridge = await fetch(new URL('/__feega/bridge.js', shown.url));
assert.equal(bridge.status, 200, 'the proxy in front of a picked app serves the bridge');

console.log('picked app preview ok');
process.exit(0);
