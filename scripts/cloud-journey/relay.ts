import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { LOOPBACK, PRODUCTION_RELAY_COMMIT, Port, RELAY_DIR, ROOT, urlOf } from './paths';
import { startOwned, waitFor, TOOL_PATH } from './proc';

export const RELAY_SIGNING_SECRET = 'journey-relay-secret-not-production';

const RELAY_NAME = 'relay';
const RELAY_READY_TIMEOUT_MS = 90_000;
const UPGRADE_REQUIRED = 426;
const MODULES_CANDIDATES = [join(ROOT, 'relay/node_modules'), join(ROOT, '../../../relay/node_modules')];

function extractProductionRelay(): void {
  mkdirSync(RELAY_DIR, { recursive: true });
  const archive = execFileSync('git', ['archive', PRODUCTION_RELAY_COMMIT, 'relay', 'packages/share-protocol'], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
  execFileSync('tar', ['-x', '-C', RELAY_DIR], { input: archive });
}

function linkModules(): void {
  const target = join(RELAY_DIR, 'relay/node_modules');
  const source = MODULES_CANDIDATES.find(existsSync);
  if (!source) {
    throw new Error('relay/node_modules not found: run npm ci in relay/ of the main checkout');
  }
  existsSync(target) || symlinkSync(source, target);
}

export async function startRelay(): Promise<void> {
  existsSync(join(RELAY_DIR, 'relay')) || extractProductionRelay();
  linkModules();

  startOwned(RELAY_NAME, join(RELAY_DIR, 'relay/node_modules/.bin/wrangler'), [
    'dev', '--local', '--ip', LOOPBACK, '--port', String(Port.Relay), '--inspector-port', String(Port.RelayInspector),
    '--var', `VISITOR_BASE:localhost:${Port.Relay}`,
    '--var', `WEB_ORIGIN:http://localhost:${Port.App}`,
    '--var', `RELAY_SIGNING_SECRET:${RELAY_SIGNING_SECRET}`
  ], { cwd: join(RELAY_DIR, 'relay'), env: { WRANGLER_SEND_METRICS: 'false', PATH: TOOL_PATH } });

  await waitFor(RELAY_NAME, async () => (await fetch(`${urlOf(Port.Relay)}/host`)).status === UPGRADE_REQUIRED, RELAY_READY_TIMEOUT_MS);
}
