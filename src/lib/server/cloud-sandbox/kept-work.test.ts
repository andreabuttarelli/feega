import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { QUIET_MS, TICK_MS, autosaveTick, memorySaved, type TickContext } from './autosave';
import { changesProbe, machineMadeScript } from './bootstrap';
import type { BaseEntry } from './collect';
import type { Entry } from './save-out';
import { fakeGithub } from './testing/fake-github-write';
import { realBox, type RealBox } from './testing/real-box';

const T0 = Date.UTC(2026, 11, 23, 17, 0, 0);
const SELF_IGNORE = '*\n';
const PROJECT = { id: 'p1', orgId: 'org-1', repo: 'acme/site', baseSha: 'base0', name: 'Site' };
const PLACED = 'a'.repeat(40);

const boxes: RealBox[] = [];

afterEach(() => boxes.splice(0).forEach((box) => box.discard()));

function world(base: BaseEntry[] = []) {
  const box = realBox();
  boxes.push(box);
  const gh = fakeGithub();
  const store = memorySaved();
  const ctx = (nowMs: number): TickContext => ({ run: box.run, gh: { ...gh, baseEntries: async () => base }, store, busy: new Set(), nowMs, project: PROJECT });

  const saveAfterQuiet = async () => {
    await autosaveTick(ctx(T0 + TICK_MS));
    await autosaveTick(ctx(T0 + TICK_MS + QUIET_MS));
  };

  const sent = (): string[] => (gh.trees.at(-1)!.entries as Entry[]).filter((entry) => entry.sha !== null).map((entry) => entry.path).sort();
  const deleted = (): string[] => (gh.trees.at(-1)!.entries as Entry[]).filter((entry) => entry.sha === null).map((entry) => entry.path).sort();

  return { box, gh, store, ctx, saveAfterQuiet, sent, deleted };
}

const FEEGA_WORK = ['.feega/boards/home/board.json', '.feega/boards/home/frame-1.webp', '.feega/flows/onboarding.json', '.feega/agents/designer.md', '.feega/agents/designer/MEMORY.md', '.feega/views/notes.json', '.feega/design.json', '.feega/swarm.json', '.feega/MEMORY.md', '.feega/routines/weekly.json'];

const MACHINE_ONLY = ['.feega/cache/view-runs.json', '.feega/preview/hero/index.html', '.feega/chats/chat-1.jsonl', '.feega/signals/state.json', '.feega/attachments/chat-1/brief.pdf', '.feega/visual/capture.png', '.feega/locks.json', '.feega/outbox/draft.json', '.feega/proposals-undo/p1.json', '.feega/editors/e1.json'];

describe('what Cloud saves of a project', () => {
  it('sees a board made after the last save, and saves it with flows, agents and a code edit', async () => {
    const { box, ctx, saveAfterQuiet, sent, store } = world();
    box.write('src/app.ts', 'one');
    await autosaveTick(ctx(T0));
    const before = (await store.get('p1'))!.autosave.seenTree;

    box.write('src/app.ts', 'two');
    FEEGA_WORK.forEach((path) => box.write(path, path));
    await saveAfterQuiet();

    expect((await store.get('p1'))!.autosave.seenTree).not.toBe(before);
    expect(sent()).toEqual(['src/app.ts', ...FEEGA_WORK].sort());
  });

  it('leaves chats, caches, previews and the rest of what only belongs to the machine', async () => {
    const { box, ctx, saveAfterQuiet, sent } = world();
    await autosaveTick(ctx(T0));

    box.write('.feega/chats/.gitignore', SELF_IGNORE);
    box.write('.feega/signals/.gitignore', SELF_IGNORE);
    MACHINE_ONLY.forEach((path) => box.write(path, path));
    box.write('.feega/boards/home/board.json', 'board');
    await saveAfterQuiet();

    expect(sent()).toEqual(['.feega/boards/home/board.json']);
  });

  it('still saves boards when the project itself ignores one of the machine-only folders', async () => {
    const { box, ctx, saveAfterQuiet, sent } = world();
    await autosaveTick(ctx(T0));

    box.write('.gitignore', '.feega/cache\n');
    box.write('.feega/cache/view-runs.json', 'cache');
    box.write('.feega/boards/home/board.json', 'board');
    await saveAfterQuiet();

    expect(sent()).toEqual(['.feega/boards/home/board.json', '.gitignore']);
  });

  it('deletes a board that was removed in the machine', async () => {
    const { box, ctx, saveAfterQuiet, deleted } = world([{ path: '.feega/boards/old/board.json', mode: '100644', sha: PLACED }]);
    box.write('src/app.ts', 'one');
    await autosaveTick(ctx(T0));

    box.write('src/app.ts', 'two');
    await saveAfterQuiet();

    expect(deleted()).toEqual(['.feega/boards/old/board.json']);
  });

  it('does not delete what the repository holds under a folder that stays on the machine', async () => {
    const { box, ctx, saveAfterQuiet, deleted } = world([{ path: '.feega/cache/view-runs.json', mode: '100644', sha: PLACED }, { path: 'node_modules/x/index.js', mode: '100644', sha: PLACED }]);
    box.write('src/app.ts', 'one');
    await autosaveTick(ctx(T0));

    box.write('src/app.ts', 'two');
    await saveAfterQuiet();

    expect(deleted()).toEqual([]);
  });

  it('holds back a board that carries a secret', async () => {
    const { box, ctx, saveAfterQuiet, sent, store } = world();
    await autosaveTick(ctx(T0));

    box.write('.feega/agents/ops.md', `token ghp_${'x'.repeat(36)}`);
    box.write('.feega/boards/home/board.json', 'board');
    await saveAfterQuiet();

    expect(sent()).toEqual(['.feega/boards/home/board.json']);
    expect((await store.get('p1'))!.held.map((held) => held.path)).toEqual(['.feega/agents/ops.md']);
  });
});

describe('the unsaved count', () => {
  const count = async (box: RealBox) => Number((await box.run(changesProbe())).trim());

  it('counts a board and a flow made since the machine started', async () => {
    const { box } = world();
    box.write('src/app.ts', 'one');
    box.markBaseline();
    expect(await count(box)).toBe(0);

    box.write('.feega/boards/home/board.json', 'board');
    box.write('.feega/flows/onboarding.json', 'flow');

    expect(await count(box)).toBe(2);
  });

  it('does not count what only belongs to the machine', async () => {
    const { box } = world();
    box.markBaseline();

    MACHINE_ONLY.forEach((path) => box.write(path, path));

    expect(await count(box)).toBe(0);
  });
});

describe("what the machine changes by itself is not the person's work", () => {
  const LOCK = 'bun.lock';
  const OTHER_LOCK = 'package-lock.json';
  const count = async (box: RealBox) => Number((await box.run(changesProbe())).trim());

  const blobOf = (text: string) => createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0${text}`).digest('hex');
  const placed = (path: string, text: string): BaseEntry => ({ path, mode: '100644', sha: blobOf(text) });

  async function started() {
    const w = world([placed(LOCK, 'lock v1'), placed(OTHER_LOCK, '{}'), placed('src/app.ts', 'one')]);
    w.box.write(LOCK, 'lock v1');
    w.box.write(OTHER_LOCK, '{}');
    w.box.write('src/app.ts', 'one');
    await autosaveTick(w.ctx(T0));
    w.box.markBaseline();
    w.box.write(LOCK, 'lock v2 rewritten by the install');
    w.box.write('generated-by-start.json', 'GENERATED=1');
    await w.box.run(machineMadeScript());

    return w;
  }

  it('does not count a lock file the install rewrote, nor a file the start generated', async () => {
    const { box } = await started();

    expect(await count(box)).toBe(0);
  });

  it('does not save them with the board the person makes next', async () => {
    const { box, saveAfterQuiet, sent } = await started();

    box.write('.feega/boards/home/board.json', 'board');
    await saveAfterQuiet();

    expect(sent()).toEqual(['.feega/boards/home/board.json']);
  });

  it('counts and saves them once the person or an agent edits them afterwards', async () => {
    const { box, saveAfterQuiet, sent } = await started();

    box.write(LOCK, 'lock v3 edited afterwards');
    await saveAfterQuiet();

    expect(await count(box)).toBe(1);
    expect(sent()).toEqual([LOCK]);
  });

  it('keeps the ledger of the first start, so a later run does not swallow edits', async () => {
    const { box } = await started();
    box.write('src/app.ts', 'edited by the person');

    await box.run(machineMadeScript());

    expect(await count(box)).toBe(1);
  });
});
