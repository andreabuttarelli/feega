import { gunzipSync } from 'node:zlib';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { QUIET_MS, TICK_MS, Urgency, Verdict, autosaveTick, memorySaved, type SavedWork, type TickContext } from './autosave';
import { Backstop, OVERRUN_LIMIT_MS, saveOrCopy, type BackstopDeps } from './backstop';
import { NOT_FETCHED, changesProbe, filesProbe, lastRunWipe } from './bootstrap';
import { Few, MAX_FILE_BYTES } from './collect';
import { memoryCopies } from './copy';
import type { SandboxRow } from './ledger-db';
import { SandboxState } from './states';
import { gitGithub, type GitHub } from './testing/git-github';
import { Fetched, realBox, type RealBox } from './testing/real-box';
import { Visibility } from './visibility';

const MARKS = ['.feega-files', '.feega-machine-made'];
const T0 = Date.UTC(2026, 11, 24, 9, 0, 0);
const PROJECT = { id: 'p1', orgId: 'org-1', repo: 'acme/site', name: 'site' };
const BOARD = '.feega/boards/home/board.json';
const FILES = Object.fromEntries(Array.from({ length: 12 }, (_unused, index) => [`src/page-${index}.ts`, `page ${index}\n`]));

const boxes: RealBox[] = [];
const hubs: GitHub[] = [];

afterEach(() => {
  boxes.splice(0).forEach((box) => box.discard());
  hubs.splice(0).forEach((hub) => hub.discard());
});

const boxOf = (fetched: Fetched): RealBox => {
  const box = realBox(fetched);
  boxes.push(box);

  return box;
};

function world(visibility: Visibility | null) {
  const hub = gitGithub();
  hubs.push(hub);
  const base = hub.push(FILES);
  const store = memorySaved();
  const copies = memoryCopies();
  const gh = { ...hub, visibility: async () => visibility as Visibility };
  const row = { id: 'r1', orgId: 'org-1', projectId: 'p1', repo: 'acme/site', providerName: 'box-1', state: SandboxState.Running, baseSha: base, deadlineAtMs: T0 } as SandboxRow;
  const tick = (box: RealBox, nowMs: number): TickContext => ({ run: box.run, gh, store, copies, busy: new Set(), nowMs, urgency: Urgency.Now, project: { ...PROJECT, baseSha: base } });
  const deps = (box: RealBox, nowMs: number): BackstopDeps => ({ provider: { run: async (_name: string, command: { args: string[] }) => ({ exitCode: 0, stderr: '', stdout: await box.run(command.args[1]) }) } as never, saved: store, copies, github: async () => gh, nowMs: () => nowMs });

  async function saved(): Promise<{ box: RealBox; good: SavedWork }> {
    const box = boxOf(Fetched.Whole);
    Object.entries(FILES).forEach(([path, text]) => box.write(path, text));
    box.markBaseline();
    await autosaveTick(tick(box, T0));
    box.write(BOARD, 'my board\n');
    await autosaveTick(tick(box, T0 + TICK_MS));

    return { box, good: (await store.get('p1'))! };
  }

  const filesOf = (work: SavedWork): string[] => (work.copy ? (JSON.parse(gunzipSync(Buffer.from(copies.held.get(work.copy.path)!)).toString()) as { files: { path: string }[] }).files.map((file) => file.path) : hub.paths(work.lastSha!));

  return { hub, store, copies, row, tick, deps, saved, filesOf };
}

describe.each([Visibility.Private, Visibility.Public])('a machine that has not fetched the files yet, %s repository', (visibility) => {
  it('counts no unsaved change', async () => {
    expect((await boxOf(Fetched.Nothing).run(changesProbe())).trim()).toBe('0');
  });

  it('never saves over the last good save', async () => {
    const { store, tick, saved, filesOf } = world(visibility);
    const { good } = await saved();
    const empty = boxOf(Fetched.Nothing);

    expect(await autosaveTick(tick(empty, T0 + 10 * TICK_MS))).toBe(Verdict.Wait);
    await autosaveTick(tick(empty, T0 + 10 * TICK_MS + QUIET_MS));

    expect(await store.get('p1')).toEqual(good);
    expect(filesOf(good)).toContain(BOARD);
  });

  it('stops without a save, and the last good save is as it was', async () => {
    const { store, row, deps, saved } = world(visibility);
    const { good } = await saved();

    expect((await saveOrCopy(deps(boxOf(Fetched.Nothing), T0 + 10 * TICK_MS), row)).stop).toBe(true);
    expect(await store.get('p1')).toEqual(good);
  });
});

describe.each([Visibility.Private, Visibility.Public])('a machine whose files went missing, %s repository', (visibility) => {
  it('keeps the last good save, puts what is there aside, and says so', async () => {
    const { store, copies, row, deps, saved, filesOf } = world(visibility);
    const { box, good } = await saved();
    Object.keys(FILES).slice(1).forEach((path) => box.remove(path));

    expect((await saveOrCopy(deps(box, T0 + 10 * TICK_MS), row)).stop).toBe(true);

    const after = (await store.get('p1'))!;
    expect(after.lastSha).toBe(good.lastSha);
    expect(after.copy?.path).toBe(good.copy?.path);
    expect(filesOf(after)).toContain(BOARD);
    expect(after.lastError).toBe('files-missing');
    expect(copies.held.has(after.aside!.path)).toBe(true);
  });

  it('still saves a person who moved every file', async () => {
    const { store, tick, saved, filesOf } = world(visibility);
    const { box } = await saved();
    Object.entries(FILES).forEach(([path, text]) => (box.remove(path), box.write(path.replace('src/', 'app/'), text)));

    await autosaveTick(tick(box, T0 + 10 * TICK_MS));

    expect((await store.get('p1'))!.lastError).toBeNull();
    expect(filesOf((await store.get('p1'))!)).toContain('app/page-0.ts');
  });
});

describe.each([Visibility.Private, Visibility.Public])('the first check of a project, %s repository', (visibility) => {
  const fetched = (box: RealBox) => {
    Object.entries(FILES).forEach(([path, text]) => box.write(path, text));
    box.markBaseline();
  };

  it('saves an edit made before it', async () => {
    const { store, tick, filesOf } = world(visibility);
    const box = boxOf(Fetched.Whole);
    fetched(box);
    box.write(BOARD, 'first minute\n');

    await autosaveTick(tick(box, T0));

    const work = (await store.get('p1'))!;
    expect(filesOf(work)).toContain(BOARD);
    expect(work.autosave.savedAtMs).toBe(T0);
  });

  it('sends nothing and never claims a save when nothing was edited', async () => {
    const { hub, store, copies, tick } = world(visibility);
    const box = boxOf(Fetched.Whole);
    fetched(box);

    expect(await autosaveTick(tick(box, T0))).toBe(Verdict.Idle);

    const work = (await store.get('p1'))!;
    expect(work.autosave.savedAtMs).toBe(0);
    expect(work.autosave.savedTree).toBe(work.autosave.seenTree);
    expect(work.lastSha).toBeNull();
    expect(copies.held.size).toBe(0);
    expect(hub.branches()).toEqual(['main']);
  });
});

describe('a person who removed most files on purpose', () => {
  const cleaned = async (visibility: Visibility) => {
    const made = world(visibility);
    const { box } = await made.saved();
    Object.keys(FILES).slice(1).forEach((path) => box.remove(path));
    box.write('app/new.ts', 'new framework\n');
    await saveOrCopy(made.deps(box, T0 + 10 * TICK_MS), made.row);

    return { ...made, box };
  };

  it.each([Visibility.Private, Visibility.Public])('says so once and every later save goes through, %s repository', async (visibility) => {
    const { store, row, deps, box, tick, filesOf } = await cleaned(visibility);

    await saveOrCopy(deps(box, T0 + 20 * TICK_MS), row, Few.Meant);
    expect((await store.get('p1'))!.lastError).toBeNull();
    expect(filesOf((await store.get('p1'))!)).toContain('app/new.ts');

    box.write('app/more.ts', 'more\n');
    await autosaveTick(tick(box, T0 + 30 * TICK_MS));
    expect(filesOf((await store.get('p1'))!)).toContain('app/more.ts');
  });

  it('can never mean an empty project', async () => {
    const { store, row, deps, box } = await cleaned(Visibility.Private);
    const before = (await store.get('p1'))!.lastSha;
    [Object.keys(FILES)[0], 'app/new.ts', BOARD].forEach((path) => box.remove(path));

    await saveOrCopy(deps(box, T0 + 20 * TICK_MS), row, Few.Meant);

    expect((await store.get('p1'))!.lastSha).toBe(before);
  });
});

describe('a machine made before it told when its files were complete', () => {
  it('is saved like any other, also while its host starts again and its log is empty', async () => {
    const { store, row, deps, saved, filesOf } = world(Visibility.Private);
    const { box } = await saved();
    const root = join(box.app, '..');
    MARKS.forEach((name) => rmSync(join(root, name), { force: true }));
    writeFileSync(join(root, 'boot.log'), 'boot: tarball\nboot: host\nboot: start\n');
    await box.run(lastRunWipe());
    box.write(BOARD, 'old disk, new edit\n');

    expect((await box.run(filesProbe())).trim()).not.toBe(NOT_FETCHED);
    await saveOrCopy(deps(box, T0 + 10 * TICK_MS), row);

    expect(filesOf((await store.get('p1'))!)).toContain(BOARD);
  });
});

describe('a stop that cannot ask', () => {
  it.each([null, 'throws'])('pushes nothing when GitHub does not say whether the repository is public: %s', async (answer) => {
    const { hub, row, deps, saved } = world(Visibility.Public);
    const { box } = await saved();
    box.write(BOARD, 'last touch\n');
    const asked = deps(box, T0 + 10 * TICK_MS);
    const gh = { ...hub, visibility: async () => (answer === null ? (null as never) : Promise.reject(new Error('GitHub is down'))) };

    const result = await saveOrCopy({ ...asked, github: async () => gh }, row);

    expect(result.stop).toBe(true);
    expect(hub.branches()).toEqual(['main']);
  });

  it('holds a machine that does not answer, and lets it go once it is far past its time', async () => {
    const { row, deps, saved } = world(Visibility.Private);
    const { box } = await saved();
    const silent = (nowMs: number): BackstopDeps => ({ ...deps(box, nowMs), provider: { run: async () => Promise.reject(new Error('no answer')) } as never });

    expect(await saveOrCopy(silent(T0 + TICK_MS), row)).toEqual({ stop: false, how: Backstop.Held });
    expect(await saveOrCopy(silent(T0 + OVERRUN_LIMIT_MS + TICK_MS), row)).toEqual({ stop: true, how: Backstop.Overrun });
  });
});

describe.each([Visibility.Private, Visibility.Public])('one file too heavy to save, %s repository', (visibility) => {
  it('does not hold back the rest, and is named', async () => {
    const { store, tick, saved, filesOf } = world(visibility);
    const { box } = await saved();
    box.write('film.mp4', 'x'.repeat(MAX_FILE_BYTES + 1));
    box.write('.env', 'KEY=1\n');
    box.write(BOARD, 'after the film\n');

    await autosaveTick(tick(box, T0 + 10 * TICK_MS));

    const work = (await store.get('p1'))!;
    expect(work.lastError).toBeNull();
    expect(work.autosave.savedAtMs).toBe(T0 + 10 * TICK_MS);
    expect(filesOf(work)).toContain(BOARD);
    expect(filesOf(work)).not.toContain('film.mp4');
    expect(work.held.map((file) => file.path).sort()).toEqual(['.env', 'film.mp4']);
  });
});

describe('a normal stop', () => {
  it('of a public repository pushes nothing to GitHub and keeps the work in the private copy', async () => {
    const { hub, store, row, deps, saved, filesOf } = world(Visibility.Public);
    const { box } = await saved();
    box.write(BOARD, 'last touch\n');

    const result = await saveOrCopy(deps(box, T0 + 10 * TICK_MS), row);

    expect(result.stop).toBe(true);
    expect(hub.branches()).toEqual(['main']);
    expect((await store.get('p1'))!.visible ?? null).toBeNull();
    expect(filesOf((await store.get('p1'))!)).toContain(BOARD);
  });

  it('of a private repository still leaves the branch', async () => {
    const { hub, row, deps, saved } = world(Visibility.Private);
    const { box } = await saved();

    expect((await saveOrCopy(deps(box, T0 + 10 * TICK_MS), row)).how).toBe(Backstop.Saved);
    expect(hub.branches().some((branch) => branch.startsWith('feega/'))).toBe(true);
  });
});
