import { describe, expect, it } from 'vitest';
import { cleanSaved, type Cleaning } from './clean-saved';
import { COPY_TTL_MS, memoryCopies } from './copy';
import { emptySaved, freshAutosave, type SavedWork } from './autosave';

const NOW = Date.UTC(2026, 11, 22);
const DAY = 86_400_000;

type World = { merged: Set<string>; removedRefs: string[]; mails: string[] };

function setup(rows: Record<string, SavedWork>) {
  const copies = memoryCopies();
  const world: World = { merged: new Set(), removedRefs: [], mails: [] };
  const stored = new Map(Object.entries(rows));
  const cleaning: Cleaning = {
    all: async () => [...stored.entries()].map(([projectId, saved]) => ({ projectId, repo: 'acme/site', saved })),
    put: async (projectId, saved) => void stored.set(projectId, saved),
    copies,
    isMerged: async (_org, _repo, sha) => world.merged.has(sha),
    removeRef: async (_org, _repo, ref) => void world.removedRefs.push(ref),
    notifyKept: async (projectId, _repo, warning) => void world.mails.push(`${projectId}:${warning.kind}:${warning.deleteOnMs}`),
    nowMs: () => NOW
  };

  return { cleaning, world, copies, stored };
}

const onGithub: SavedWork = { ...emptySaved('org-1', 'abc123', NOW), autosave: freshAutosave('tree', NOW) };

const withCopy = (path: string, ageDays: number): SavedWork => ({ ...onGithub, lastSha: 'c0de0001', copy: { path, expiresAtMs: NOW - ageDays * DAY + COPY_TTL_MS } });

describe('cleaning up refs and copies', () => {
  it('keeps a copy inside its 14 days', async () => {
    const { cleaning, copies } = setup({ p1: withCopy('c1', 5) });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);

    expect(copies.held.has('c1')).toBe(true);
  });

  it('keeps an expired copy whose work was neither merged nor downloaded', async () => {
    const { cleaning, copies } = setup({ p1: { ...withCopy('c1', 20), lastSha: 'c0de0001' } });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);

    expect(copies.held.has('c1')).toBe(true);
  });

  it('removes an expired copy that was downloaded', async () => {
    const { cleaning, copies, stored } = setup({ p1: withCopy('c1', 20) });
    await copies.put('c1', new Uint8Array([1]));
    stored.set('p1', { ...withCopy('c1', 20), copy: { ...withCopy('c1', 20).copy!, downloadedAtMs: NOW - DAY } });
    await cleanSaved(cleaning);

    expect(copies.held.has('c1')).toBe(false);
    expect(stored.get('p1')?.copy).toBeNull();
  });

  it('removes an expired copy whose saved commit was merged', async () => {
    const { cleaning, copies, world } = setup({ p1: { ...withCopy('c1', 20), lastSha: 'c0de0001' } });
    await copies.put('c1', new Uint8Array([1]));
    world.merged.add('c0de0001');
    await cleanSaved(cleaning);

    expect(copies.held.has('c1')).toBe(false);
  });

  it('removes an autosave ref only when its commit was merged', async () => {
    const merged = { ...emptySaved('org-1', 'abc123', NOW), ref: 'refs/feega/autosave/a', lastSha: 'c0de0001' };
    const open = { ...emptySaved('org-1', 'abc123', NOW), ref: 'refs/feega/autosave/b', lastSha: 'c0de0002' };
    const { cleaning, world } = setup({ p1: merged, p2: open });
    world.merged.add('c0de0001');
    await cleanSaved(cleaning);

    expect(world.removedRefs).toEqual(['refs/feega/autosave/a']);
  });

  it('never removes a ref that holds nothing it knows to be merged, whatever its age', async () => {
    const old = { ...emptySaved('org-1', 'abc123', NOW - 90 * DAY), ref: 'refs/feega/autosave/a', lastSha: 'c0de0001' };
    const { cleaning, world } = setup({ p1: old });
    await cleanSaved(cleaning);

    expect(world.removedRefs).toEqual([]);
  });

  it('tells the person once, at 14 days, that the copy is kept longer', async () => {
    const { cleaning, copies, world } = setup({ p1: { ...withCopy('c1', 15), lastSha: 'c0de0001' } });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);
    await cleanSaved(cleaning);

    expect(world.mails).toEqual([`p1:longer:${NOW + 45 * DAY}`]);
  });

  it('does not tell anyone when the copy is removed because it was downloaded', async () => {
    const downloaded = { ...withCopy('c1', 20), copy: { ...withCopy('c1', 20).copy!, downloadedAtMs: NOW - DAY } };
    const { cleaning, copies, world } = setup({ p1: downloaded });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);

    expect(world.mails).toEqual([]);
  });

  it('warns a second time a week before day 60, with the date it will be deleted', async () => {
    const first = withCopy('c1', 54);
    const { cleaning, copies, world } = setup({ p1: { ...first, copy: { ...first.copy!, mailedAtMs: NOW - 39 * DAY } } });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);
    await cleanSaved(cleaning);

    expect(world.mails).toEqual([`p1:final:${NOW + 6 * DAY}`]);
  });

  it('removes a copy nobody came for only after both warnings and day 60', async () => {
    const old = withCopy('c1', 61);
    const { cleaning, copies } = setup({ p1: { ...old, copy: { ...old.copy!, mailedAtMs: NOW - 46 * DAY, warnedAtMs: NOW - 8 * DAY } } });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);

    expect(copies.held.has('c1')).toBe(false);
  });

  it('never removes a copy that was not warned twice, even after 60 days', async () => {
    const { cleaning, copies, world } = setup({ p1: withCopy('c1', 61) });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);

    expect(copies.held.has('c1')).toBe(true);
    expect(world.mails).toHaveLength(1);
  });

  it('waits a week after the second warning before removing', async () => {
    const old = withCopy('c1', 61);
    const { cleaning, copies } = setup({ p1: { ...old, copy: { ...old.copy!, mailedAtMs: NOW - 46 * DAY, warnedAtMs: NOW - 2 * DAY } } });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);

    expect(copies.held.has('c1')).toBe(true);
  });

  it('never expires a copy while it is the only copy of the work, whatever its age', async () => {
    const only: SavedWork = { ...withCopy('c1', 90), lastSha: null };
    const { cleaning, copies, world, stored } = setup({ p1: { ...only, copy: { ...only.copy!, mailedAtMs: NOW - 70 * DAY, warnedAtMs: NOW - 40 * DAY } } });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);

    expect(copies.held.has('c1')).toBe(true);
    expect(stored.get('p1')?.copy?.path).toBe('c1');
    expect(world.mails).toEqual([]);
  });

  it('expires it as before once a later save put the work on GitHub', async () => {
    const saved: SavedWork = { ...withCopy('c1', 90), lastSha: 'c0de0001' };
    const { cleaning, copies } = setup({ p1: { ...saved, copy: { ...saved.copy!, mailedAtMs: NOW - 70 * DAY, warnedAtMs: NOW - 40 * DAY } } });
    await copies.put('c1', new Uint8Array([1]));
    await cleanSaved(cleaning);

    expect(copies.held.has('c1')).toBe(false);
  });
});
