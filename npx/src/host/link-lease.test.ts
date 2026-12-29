import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { linkLease } from './link-lease';

const home = mkdtempSync(join(tmpdir(), 'feega-lease-'));
const alive = new Set([1, 2]);
const leaseOf = (pid: number) => linkLease(home, pid, (other) => alive.has(other));

afterEach(() => rmSync(join(home, '.feega'), { recursive: true, force: true }));

describe('one link per computer', () => {
  it('goes to one process while it lives, then to the next', () => {
    expect(leaseOf(1).tryClaim()).toBe(true);
    expect(leaseOf(2).tryClaim()).toBe(false);

    alive.delete(1);

    expect(leaseOf(2).tryClaim()).toBe(true);
    alive.add(1);
  });

  it('moves to the process where the person asks for the code', () => {
    leaseOf(1).tryClaim();

    leaseOf(2).claim();

    expect(leaseOf(1).holds()).toBe(false);
  });
});
