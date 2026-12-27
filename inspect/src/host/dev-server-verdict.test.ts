import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { StartCause, startDev, startDevNow, type Refused, type Running, type StartHooks } from './dev-server';
import { InstallPolicy } from './install-policy';

const LAUNCHER = mkdtempSync(join(tmpdir(), 'feega-launcher-'));
const SLOW_REPLY_MS = 1000;

const SLOW_JSON_SERVER = `node -e "require('http').createServer((q,r)=>setTimeout(()=>{r.setHeader('content-type','application/json');r.end('{}')},${SLOW_REPLY_MS})).listen(process.env.PORT,'127.0.0.1')"`;

function app(dev: string) {
  const root = mkdtempSync(join(tmpdir(), 'feega-verdict-'));
  mkdirSync(join(root, 'node_modules'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'app', scripts: { dev } }));
  return root;
}

const hooks = () => ({ log: vi.fn(), installing: vi.fn(), waiting: vi.fn(), spawned: vi.fn(), declined: vi.fn(), install: InstallPolicy.Skip, signal: new AbortController().signal }) satisfies StartHooks;

describe('an app that answers with JSON', () => {
  it('opens without waiting for the first page, and the verdict says it is not a web app', async () => {
    const started = (await startDevNow(app(SLOW_JSON_SERVER), LAUNCHER, hooks())) as Running;
    let judged = false;
    void started.verdict?.then(() => (judged = true));

    expect(judged).toBe(false);
    const refusal = (await started.verdict) as Refused;
    started.stop();
    expect(refusal.cause).toBe(StartCause.NotWeb);
  }, 20_000);

  it('is refused by startDev, which waits for the verdict', async () => {
    const out = (await startDev(app(SLOW_JSON_SERVER), LAUNCHER, hooks())) as Refused;

    expect(out.cause).toBe(StartCause.NotWeb);
  }, 20_000);
});
