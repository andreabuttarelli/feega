import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ANSWERS_JSON, apiMessage } from './diagnosis';
import { StartCause, startDev, stopSpawned, type Refused, type StartHooks } from './dev-server';
import { InstallPolicy } from './install-policy';

const LAUNCHER = mkdtempSync(join(tmpdir(), 'feega-launcher-'));
const STOP_WAIT_MS = 5000;
const POLL_MS = 50;

const SERVER = (type: string, body: string) => `node -e "require('http').createServer((q,r)=>{r.setHeader('content-type','${type}');r.end('${body}')}).listen(process.env.PORT,'127.0.0.1')"`;

function app(dev: string) {
  const root = mkdtempSync(join(tmpdir(), 'feega-api-'));
  mkdirSync(join(root, 'node_modules'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'svc', scripts: { dev } }));

  return root;
}

const hooks = () => ({ log: vi.fn(), installing: vi.fn(), waiting: vi.fn(), spawned: vi.fn(), declined: vi.fn(), install: InstallPolicy.Skip, signal: new AbortController().signal }) satisfies StartHooks;

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
};

async function gone(pid: number): Promise<boolean> {
  for (let waited = 0; waited < STOP_WAIT_MS; waited += POLL_MS) {
    if (!alive(pid)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }

  return false;
}

describe('a dev server that answers JSON', () => {
  it('is refused as an API and the process it started is stopped', async () => {
    const seen = hooks();

    const out = (await startDev(app(SERVER('application/json', '{}')), LAUNCHER, seen)) as Refused;

    expect(out).toMatchObject({ cause: StartCause.NotWeb, refused: apiMessage(ANSWERS_JSON) });
    expect(await gone(seen.spawned.mock.calls[0][0])).toBe(true);
  });

  it('a server that answers a page is started', async () => {
    const seen = hooks();

    const out = await startDev(app(SERVER('text/html', '<h1>hi</h1>')), LAUNCHER, seen);

    expect('refused' in out).toBe(false);
    if (!('refused' in out)) {
      out.stop();
    }
  });
});

describe('the processes this one started', () => {
  it('all stop when asked, even before the server is handed over', async () => {
    const seen = hooks();
    const started = await startDev(app(SERVER('text/html', '<h1>hi</h1>')), LAUNCHER, seen);

    stopSpawned();

    expect('refused' in started).toBe(false);
    expect(await gone(seen.spawned.mock.calls[0][0])).toBe(true);
  });
});
