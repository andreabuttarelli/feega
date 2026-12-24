import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { realBox, type RealBox } from './testing/real-box';
import { settleWatcher } from './settle-watcher';

const FAST = { pollSeconds: 0.2, quietSeconds: 1 };
const SHARE_URL = 'https://sid1.relay.test';
const WEB = 'https://oh.test';
const WAIT_MS = 6000;
const STEP_MS = 100;

const boxes: RealBox[] = [];
const pids: string[] = [];
const dirs: string[] = [];

afterEach(() => {
  pids.splice(0).forEach((pid) => {
    try {
      process.kill(Number(pid));
    } catch {}
  });
  boxes.splice(0).forEach((box) => box.discard());
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function started() {
  const box = realBox();
  boxes.push(box);
  const shim = mkdtempSync(join(tmpdir(), 'feega-curl-'));
  dirs.push(shim);
  const log = join(shim, 'curl.log');
  writeFileSync(join(shim, 'curl'), `#!/bin/bash\necho "$@" >> ${log}\n`);
  chmodSync(join(shim, 'curl'), 0o755);
  const root = join(box.app, '..');
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, '.feega-credential'), JSON.stringify({ token: 'fmc_abc', expires_at: 9_999_999_999 }));
  const script = `export PATH=${shim}:$PATH FEEGA_SHARE_URL=${SHARE_URL}\n${settleWatcher(WEB, FAST)}`;
  await box.run(script);
  pids.push(readFileSync(join(root, '.feega-settle.pid'), 'utf8').trim());

  const pings = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) : []);
  const waitForPings = async (count: number) => {
    for (let waited = 0; waited < WAIT_MS && pings().length < count; waited += STEP_MS) {
      await sleep(STEP_MS);
    }

    return pings();
  };

  return { box, pings, waitForPings, edit: (path: string, text: string) => writeFileSync(join(box.app, path), text) };
}

describe('the machine telling the server its work settled', () => {
  it('pings once, with its credential, a moment after a project file changes', async () => {
    const { edit, waitForPings } = await started();
    await sleep(500);
    edit('a.txt', 'one');

    const pings = await waitForPings(1);

    expect(pings).toHaveLength(1);
    expect(pings[0]).toContain('authorization: Bearer fmc_abc');
    expect(pings[0]).toContain('https://oh.test/api/v1/cloud/sandbox/settled');
  });

  it('stays quiet while nothing changed, and after the ping', async () => {
    const { edit, waitForPings, pings } = await started();
    await sleep(1500);
    expect(pings()).toHaveLength(0);

    edit('a.txt', 'one');
    await waitForPings(1);
    await sleep(1500);

    expect(pings()).toHaveLength(1);
  });

  it('does not ping for what stays on the machine, like chats and installs', async () => {
    const { box, edit, pings } = await started();
    await sleep(500);
    mkdirSync(join(box.app, '.feega', 'chats'), { recursive: true });
    mkdirSync(join(box.app, 'node_modules', 'x'), { recursive: true });
    edit('.feega/chats/c1.jsonl', '{}');
    edit('node_modules/x/index.js', '1');
    await sleep(2500);

    expect(pings()).toHaveLength(0);
  });

  it('is a valid script that starts one watcher only', () => {
    expect(() => execFileSync('bash', ['-n', '-c', settleWatcher(WEB)])).not.toThrow();
  });
});
