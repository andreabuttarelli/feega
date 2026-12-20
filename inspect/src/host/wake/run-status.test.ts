import { mkdtempSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RUN_FILE, runStatus } from './run-status';

const folder = () => mkdtempSync(join(tmpdir(), 'run-status-'));

describe('the run status', () => {
  it('reads back what a running wakeup wrote, and nothing after it ends', async () => {
    const status = runStatus(folder());

    expect(await status.read()).toBeNull();

    await status.set({ agent: 'Developer', line: 'new-commits on /pricing' });
    expect(await status.read()).toEqual({ agent: 'Developer', line: 'new-commits on /pricing' });

    await status.set(null);
    expect(await status.read()).toBeNull();
  });

  it('treats a damaged file as no run', async () => {
    const root = folder();
    const status = runStatus(root);
    await status.set({ agent: 'a', line: 'b' });
    await writeFile(join(root, RUN_FILE), '{oops');

    expect(await status.read()).toBeNull();
  });
});
