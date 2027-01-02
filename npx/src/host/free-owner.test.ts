import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { freeOwner } from './free-owner';

const alive = () => true;

describe('the one engine of the chats with no project', () => {
  it('goes to a waiting project once its holder lets go, and the holder learns it is waited for', async () => {
    const home = mkdtempSync(join(tmpdir(), 'feega-free-owner-'));
    const holder = freeOwner(home, 1, alive);
    const waiter = freeOwner(home, 2, alive);

    expect(holder.tryClaim()).toBe(true);
    expect(waiter.tryClaim()).toBe(false);
    expect(holder.wanted()).toBe(false);
    let taken = false;
    const taking = waiter.take(async () => {
      expect(holder.wanted()).toBe(true);
      expect(taken).toBe(false);
      holder.release();
    });
    await taking.then(() => (taken = true));

    expect(holder.wanted()).toBe(false);
    expect(holder.tryClaim()).toBe(false);
  });
});
