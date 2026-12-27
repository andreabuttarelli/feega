import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

const ENDS_WITHIN_MS = 4000;

const ENGINE = `
import { whenParentGone } from ${JSON.stringify(resolve(__dirname, 'parent-gone.ts'))};
whenParentGone(() => process.exit(0));
setInterval(() => undefined, 1000);
console.log(process.pid);
`;

const alive = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

it.skipIf(process.platform === 'win32')('an engine ends when the npx that started it is killed', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'feega-npx-')), 'engine.mts');
  writeFileSync(file, ENGINE);
  const npx = spawn('/bin/sh', ['-c', `"${process.execPath}" "${file}"; true`], { stdio: ['ignore', 'pipe', 'ignore'] });
  const pid = await new Promise<number>((done) => npx.stdout.once('data', (line) => done(Number(String(line)))));

  npx.kill('SIGKILL');
  const ended = await expect.poll(() => alive(pid), { timeout: ENDS_WITHIN_MS }).toBe(false).then(() => true, () => false);
  ended || process.kill(pid, 'SIGKILL');

  expect(ended).toBe(true);
}, ENDS_WITHIN_MS * 2);
