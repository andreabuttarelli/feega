import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { QUIET_MS, TICK_MS, autosaveTick, memorySaved, type TickContext } from './autosave';
import { restoreScript } from './bootstrap';
import { copyIsNewest, copyOut, memoryCopies } from './copy';
import { GithubRefusal, GithubRefused } from './save-out';
import { gitGithub, type GitHub } from './testing/git-github';
import { realBox, type RealBox } from './testing/real-box';

const T0 = Date.UTC(2026, 11, 23, 18, 0, 0);
const PROJECT = { id: 'p1', orgId: 'org-1', repo: 'acme/site', name: 'Site' };
const BOARD = '.feega/boards/home/board.json';

const boxes: RealBox[] = [];
const hubs: GitHub[] = [];

afterEach(() => {
  boxes.splice(0).forEach((box) => box.discard());
  hubs.splice(0).forEach((hub) => hub.discard());
});

const machine = () => {
  const box = realBox();
  boxes.push(box);

  return box;
};

describe('a board made while GitHub refuses saves', () => {
  it('survives a rebuilt machine through the private copy, and reaches GitHub on the next save', async () => {
    const hub = gitGithub();
    hubs.push(hub);
    const base = hub.push({ 'index.html': '<h1>old</h1>\n' });
    const store = memorySaved();
    const refusing = { ...hub, moveRef: async () => { throw new GithubRefused(GithubRefusal.NoWrite); } };
    const tick = (box: RealBox, gh: TickContext['gh'], nowMs: number): TickContext => ({ run: box.run, gh, store, busy: new Set(), nowMs, project: { ...PROJECT, baseSha: base } });

    const first = machine();
    first.write('index.html', '<h1>old</h1>\n');
    first.markBaseline();
    await autosaveTick(tick(first, refusing, T0));
    first.write(BOARD, '{"cards":[1]}\n');
    await autosaveTick(tick(first, refusing, T0 + TICK_MS));
    await autosaveTick(tick(first, refusing, T0 + TICK_MS + QUIET_MS));
    expect((await store.get(PROJECT.id))!.lastError).toBe('no-write');

    const copies = memoryCopies();
    const made = await copyOut({ run: first.run, store: copies, orgId: PROJECT.orgId, projectId: PROJECT.id, nowMs: T0 + TICK_MS + QUIET_MS });
    expect(made.ok).toBe(true);
    const copy = made as Extract<typeof made, { ok: true }>;
    await store.put(PROJECT.id, { ...(await store.get(PROJECT.id))!, copy: { path: copy.path, expiresAtMs: copy.expiresAtMs } });
    expect(copyIsNewest((await store.get(PROJECT.id))!)).toBe(true);

    const rebuilt = machine();
    execFileSync('tar', ['-x', '-C', rebuilt.app], { input: execFileSync('git', ['archive', base], { cwd: hub.dir }) });
    rebuilt.markBaseline();
    const file = join(rebuilt.app, '..', 'copy.tgz');
    writeFileSync(file, copies.held.get(copy.path)!);
    await rebuilt.run(restoreScript(`file://${file}`, null));

    expect(readFileSync(join(rebuilt.app, BOARD), 'utf8')).toBe('{"cards":[1]}\n');
    expect(existsSync(join(rebuilt.app, 'index.html'))).toBe(true);

    const row = (await store.get(PROJECT.id))!;
    await store.put(PROJECT.id, { ...row, autosave: { ...row.autosave, savedTree: null, seenTree: null } });
    const later = T0 + 10 * QUIET_MS;
    await autosaveTick(tick(rebuilt, hub, later));
    await autosaveTick(tick(rebuilt, hub, later + QUIET_MS));

    const after = (await store.get(PROJECT.id))!;
    expect(after.lastError).toBeNull();
    expect(hub.paths(after.lastSha!)).toContain(BOARD);
    expect(copyIsNewest(after)).toBe(false);
  });
});
