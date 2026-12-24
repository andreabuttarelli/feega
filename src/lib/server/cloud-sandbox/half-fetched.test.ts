import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { QUIET_MS, TICK_MS, Urgency, Verdict, autosaveTick, memorySaved, type SavedWork, type TickContext } from './autosave';
import { Backstop, saveOrCopy, type BackstopDeps } from './backstop';
import { changesProbe } from './bootstrap';
import { memoryCopies } from './copy';
import type { SandboxRow } from './ledger-db';
import { SandboxState } from './states';
import { gitGithub, type GitHub } from './testing/git-github';
import { Fetched, realBox, type RealBox } from './testing/real-box';
import { Visibility } from './visibility';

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

function world(visibility: Visibility) {
  const hub = gitGithub();
  hubs.push(hub);
  const base = hub.push(FILES);
  const store = memorySaved();
  const copies = memoryCopies();
  const gh = { ...hub, visibility: async () => visibility };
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
