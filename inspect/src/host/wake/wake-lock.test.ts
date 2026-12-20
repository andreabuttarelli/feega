import { mkdtempSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOCK_FILE, LOCK_STALE_MS, fileLock } from './wake-lock';

const folder = () => mkdtempSync(join(tmpdir(), 'wake-lock-'));

describe('the wake lock', () => {
  it('lets one run take it until it is freed', async () => {
    const root = folder();
    const first = fileLock(root, Date.now);
    const second = fileLock(root, Date.now);

    expect(await first.take()).toBe(true);
    expect(await second.take()).toBe(false);

    await first.free();

    expect(await second.take()).toBe(true);
  });

  it('takes over a lock left by a run that died', async () => {
    const root = folder();
    const dead = fileLock(root, Date.now);
    await dead.take();
    const old = new Date(Date.now() - LOCK_STALE_MS - 1000);
    utimesSync(join(root, LOCK_FILE), old, old);

    expect(await fileLock(root, Date.now).take()).toBe(true);
  });
});
