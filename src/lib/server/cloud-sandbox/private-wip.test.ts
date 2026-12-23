import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { QUIET_MS, TICK_MS, autosaveTick, memorySaved, type TickContext } from './autosave';
import { copyIsNewest, memoryCopies } from './copy';
import { GithubRefusal, GithubRefused } from './save-out';
import { gitGithub, type GitHub } from './testing/git-github';
import { realBox, type RealBox } from './testing/real-box';
import { PUBLIC_WIP, Visibility, WIP_PLACE, WipPlace, wipPlaceOf } from './visibility';

const T0 = Date.UTC(2026, 11, 23, 18, 0, 0);
const PROJECT = { id: 'p1', orgId: 'org-1', repo: 'acme/site', name: 'Site' };
const BOARD = '.feega/boards/home/board.json';
const TOKEN = `ghp_${'x'.repeat(36)}`;
const PRIVATE_COPY: Record<Visibility, WipPlace> = { ...WIP_PLACE, [Visibility.Public]: WipPlace.PrivateCopy, [Visibility.Unknown]: WipPlace.PrivateCopy };

const boxes: RealBox[] = [];
const hubs: GitHub[] = [];

afterEach(() => {
  boxes.splice(0).forEach((box) => box.discard());
  hubs.splice(0).forEach((hub) => hub.discard());
});

function world(visible: () => Visibility, table: Record<Visibility, WipPlace>) {
  const hub = gitGithub();
  hubs.push(hub);
  const base = hub.push({ 'index.html': 'old\n' });
  const box = realBox();
  boxes.push(box);
  box.write('index.html', 'old\n');
  box.markBaseline();
  const store = memorySaved();
  const copies = memoryCopies();
  const gh = { ...hub, visibility: async () => visible() };
  const tick = (nowMs: number): TickContext => ({ run: box.run, gh, store, copies, wip: (v) => table[v], busy: new Set(), nowMs, project: { ...PROJECT, baseSha: base } });
  const saveAfterQuiet = async (at: number) => {
    await autosaveTick(tick(at));
    await autosaveTick(tick(at + QUIET_MS));
  };

  return { hub, base, box, store, copies, tick, saveAfterQuiet };
}

describe('where work in progress goes, by what GitHub says about the repository', () => {
  it('is the private copy for a public repository only when that row of the table says so', () => {
    expect(wipPlaceOf(Visibility.Public)).toBe(PUBLIC_WIP);
    expect(wipPlaceOf(Visibility.Private)).toBe(WipPlace.GithubRef);
  });

  it('counts an unknown answer as public', () => {
    expect(WIP_PLACE[Visibility.Unknown]).toBe(WIP_PLACE[Visibility.Public]);
  });
});

describe('a public repository whose work stays in the private copy', () => {
  it('saves to the private copy, writes no ref on GitHub, and shows saved', async () => {
    const { hub, base, box, store, copies, tick, saveAfterQuiet } = world(() => Visibility.Public, PRIVATE_COPY);
    await autosaveTick(tick(T0));

    box.write(BOARD, '{"cards":[1]}\n');
    await saveAfterQuiet(T0 + TICK_MS);

    const row = (await store.get(PROJECT.id))!;
    expect(row.lastError).toBeNull();
    expect(row.ref).toBe('');
    expect(row.lastSha).toBeNull();
    expect(row.autosave.savedTree).toBe(row.autosave.seenTree);
    expect(copies.held.has(row.copy!.path)).toBe(true);
    expect(hub.head()).toBe(base);
    expect(copyIsNewest(row)).toBe(true);
  });

  it('keeps only the newest copy', async () => {
    const { box, store, copies, tick, saveAfterQuiet } = world(() => Visibility.Public, PRIVATE_COPY);
    await autosaveTick(tick(T0));
    box.write(BOARD, '1\n');
    await saveAfterQuiet(T0 + TICK_MS);
    const first = (await store.get(PROJECT.id))!.copy!.path;

    box.write(BOARD, '2\n');
    await saveAfterQuiet(T0 + 10 * TICK_MS);

    expect(copies.held.has(first)).toBe(false);
    expect(copies.held.size).toBe(1);
  });

  it('keeps a file with a secret out of the copy, like the GitHub save holds it back', async () => {
    const { box, store, copies, tick, saveAfterQuiet } = world(() => Visibility.Public, PRIVATE_COPY);
    await autosaveTick(tick(T0));

    box.write('notes.md', `token ${TOKEN}\n`);
    box.write('.env', 'A=1\n');
    box.write(BOARD, 'board\n');
    await saveAfterQuiet(T0 + TICK_MS);

    const bytes = copies.held.get((await store.get(PROJECT.id))!.copy!.path)!;
    const text = execFileSync('tar', ['tzf', '-'], { input: Buffer.from(bytes) }).toString();
    expect(text).toContain('board.json');
    expect(text).not.toContain('notes.md');
    expect(text).not.toContain('.env');
  });

  it('stops writing refs the moment the repository turns public', async () => {
    let visible = Visibility.Private;
    const { hub, base, box, store, tick, saveAfterQuiet } = world(() => visible, PRIVATE_COPY);
    await autosaveTick(tick(T0));
    box.write(BOARD, 'private era\n');
    await saveAfterQuiet(T0 + TICK_MS);
    const ref = (await store.get(PROJECT.id))!;
    expect(ref.lastSha).not.toBeNull();

    visible = Visibility.Public;
    box.write(BOARD, 'public era\n');
    await saveAfterQuiet(T0 + 10 * TICK_MS);

    expect(hub.head(ref.ref)).toBe(ref.lastSha);
    expect(hub.head()).toBe(base);
    expect(copyIsNewest((await store.get(PROJECT.id))!)).toBe(true);
  });

  it('treats a GitHub that cannot be asked as public', async () => {
    const { hub, box, store, tick, saveAfterQuiet } = world(() => Visibility.Unknown, PRIVATE_COPY);
    await autosaveTick(tick(T0));

    box.write(BOARD, 'board\n');
    await saveAfterQuiet(T0 + TICK_MS);

    expect((await store.get(PROJECT.id))!.ref).toBe('');
    expect(hub.paths(hub.head())).not.toContain(BOARD);
  });
});

describe('with the table as it ships', () => {
  it('still saves a public repository to its autosave ref', async () => {
    const { hub, box, store, copies, tick, saveAfterQuiet } = world(() => Visibility.Public, WIP_PLACE);
    await autosaveTick(tick(T0));

    box.write(BOARD, 'board\n');
    await saveAfterQuiet(T0 + TICK_MS);

    const row = (await store.get(PROJECT.id))!;
    expect(PUBLIC_WIP).toBe(WipPlace.GithubRef);
    expect(hub.paths(row.lastSha!)).toContain(BOARD);
    expect(copies.held.size).toBe(0);
  });

  it('keeps a refused save refused when the copy path is not used', async () => {
    const { hub, box, store, tick } = world(() => Visibility.Private, WIP_PLACE);
    const refusing = { ...hub, visibility: async () => Visibility.Private, moveRef: async () => { throw new GithubRefused(GithubRefusal.NoWrite); } };
    await autosaveTick(tick(T0));

    box.write(BOARD, 'board\n');
    await autosaveTick({ ...tick(T0 + TICK_MS), gh: refusing });
    await autosaveTick({ ...tick(T0 + TICK_MS + QUIET_MS), gh: refusing });

    expect((await store.get(PROJECT.id))!.lastError).toBe('no-write');
  });
});
