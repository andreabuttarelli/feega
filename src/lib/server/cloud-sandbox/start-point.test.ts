import { afterEach, describe, expect, it } from 'vitest';
import { freshAutosave, memorySaved, type SavedStore, type SavedWork } from './autosave';
import { Clashed } from './clash';
import { startPointOf } from './start-point';
import type { Entry } from './save-out';
import { gitGithub, type GitHub } from './testing/git-github';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
const REPO = 'acme/site';
const REF = 'refs/feega/autosave/site-p1';
const PROJECT = { id: 'p1', repo: REPO };
const FRAME = '.feega/boards/home/frame.png';
const BOARD = '.feega/boards/home/board.json';

const worlds: GitHub[] = [];

afterEach(() => worlds.splice(0).forEach((world) => world.discard()));

async function world() {
  const gh = gitGithub();
  worlds.push(gh);
  const store: SavedStore = memorySaved();
  const base = gh.push({ 'a.txt': 'a\n', 'b.txt': 'b\n', 'c.txt': 'c\n', 'd.txt': 'd\n', 'e.txt': 'e\n', [FRAME]: Buffer.from([1, 2, 3]), [BOARD]: '{"cards":1}\n' });

  const cloudWork = async (edits: Record<string, string | Buffer | null>): Promise<SavedWork> => {
    const entries: Entry[] = await Promise.all(
      Object.entries(edits).map(async ([path, content]) => ({ path, mode: '100644', type: 'blob' as const, sha: content === null ? null : await gh.blob(REPO, Buffer.from(content).toString('base64')) }))
    );
    const tree = await gh.tree(REPO, await gh.baseTree(REPO, base), entries);
    const lastSha = await gh.commit(REPO, { message: 'Feega autosave', tree, parent: base });
    await gh.moveRef(REPO, REF, lastSha);

    return { orgId: 'org-1', baseSha: base, autosave: freshAutosave('tree', NOW), ref: REF, lastSha, held: [], lastError: null };
  };

  const open = async (saved: SavedWork | null, headSha: string | null) => {
    if (saved) {
      await store.put('p1', saved);
    }

    return startPointOf({ gh, store, project: PROJECT, saved, headSha });
  };

  const text = (commit: string, path: string) => gh.show(commit, path)?.toString() ?? null;

  return { gh, store, base, cloudWork, open, text };
}

describe('where a reopened machine starts', () => {
  it('starts from the newest commit when Cloud saved no change, although the first tick stored a row', async () => {
    const { gh, open, base } = await world();
    const pushed = gh.push({ 'a.txt': 'changed on the computer\n' });
    const saved: SavedWork = { orgId: 'org-1', baseSha: base, autosave: freshAutosave('tree', NOW), ref: '', lastSha: null, held: [], lastError: null };

    expect(await open(saved, pushed)).toEqual({ sha: pushed, resumeSha: null, clashes: [] });
  });

  it('starts from the saved base when GitHub cannot be read', async () => {
    const { cloudWork, open, base } = await world();
    const saved = await cloudWork({ 'a.txt': 'mine\n' });

    expect(await open(saved, null)).toEqual({ sha: base, resumeSha: saved.lastSha, clashes: [] });
  });

  it('starts from the saved work when nothing newer was pushed', async () => {
    const { cloudWork, open, base } = await world();
    const saved = await cloudWork({ 'a.txt': 'mine\n' });

    expect(await open(saved, base)).toEqual({ sha: base, resumeSha: saved.lastSha, clashes: [] });
  });

  it('brings the saved work onto the newest commit when other files changed', async () => {
    const { gh, cloudWork, open, text } = await world();
    const saved = await cloudWork({ 'a.txt': 'mine\n', 'new.txt': 'made in Cloud\n' });
    const pushed = gh.push({ 'b.txt': 'theirs\n' });

    const start = await open(saved, pushed);

    expect(start.sha).toBe(pushed);
    expect(start.clashes).toEqual([]);
    expect(text(start.resumeSha!, 'a.txt')).toBe('mine\n');
    expect(text(start.resumeSha!, 'new.txt')).toBe('made in Cloud\n');
    expect(text(start.resumeSha!, 'b.txt')).toBe('theirs\n');
    expect(gh.head()).toBe(pushed);
  });

  it('keeps both versions of a file changed on GitHub and in Cloud', async () => {
    const { gh, cloudWork, open, text } = await world();
    const saved = await cloudWork({ 'a.txt': 'mine\n' });
    const pushed = gh.push({ 'a.txt': 'theirs\n' });

    const start = await open(saved, pushed);

    expect(start.clashes).toEqual([{ path: 'a.txt', copy: 'a.from-github.txt', what: Clashed.BothChanged }]);
    expect(text(start.resumeSha!, 'a.txt')).toBe('mine\n');
    expect(text(start.resumeSha!, 'a.from-github.txt')).toBe('theirs\n');
    expect(gh.head()).toBe(pushed);
  });

  it('keeps a changed file that GitHub deleted, and the GitHub version of a file deleted in Cloud', async () => {
    const { gh, cloudWork, open, text } = await world();
    const saved = await cloudWork({ 'c.txt': null, 'd.txt': 'mine\n', 'e.txt': null });
    const pushed = gh.push({ 'd.txt': null, 'e.txt': 'theirs\n' });

    const start = await open(saved, pushed);

    expect(text(start.resumeSha!, 'c.txt')).toBeNull();
    expect(text(start.resumeSha!, 'd.txt')).toBe('mine\n');
    expect(text(start.resumeSha!, 'e.txt')).toBe('theirs\n');
    expect(start.clashes).toEqual([
      { path: 'd.txt', copy: null, what: Clashed.DeletedOnGithub },
      { path: 'e.txt', copy: null, what: Clashed.DeletedHere }
    ]);
  });

  it('deletes a file removed in Cloud when GitHub left it alone', async () => {
    const { gh, cloudWork, open, text } = await world();
    const saved = await cloudWork({ 'c.txt': null });
    const pushed = gh.push({ 'a.txt': 'theirs\n' });

    const start = await open(saved, pushed);

    expect(text(start.resumeSha!, 'c.txt')).toBeNull();
    expect(text(start.resumeSha!, 'a.txt')).toBe('theirs\n');
  });

  it('keeps a board image changed on both sides next to the other one', async () => {
    const { gh, cloudWork, open } = await world();
    const mine = Buffer.from([9, 9, 9, 9]);
    const theirs = Buffer.from([7, 7]);
    const saved = await cloudWork({ [FRAME]: mine });
    const pushed = gh.push({ [FRAME]: theirs });

    const start = await open(saved, pushed);

    expect(start.clashes).toEqual([{ path: FRAME, copy: '.feega/boards/home/frame.from-github.png', what: Clashed.BothChanged }]);
    expect(gh.show(start.resumeSha!, FRAME)).toEqual(mine);
    expect(gh.show(start.resumeSha!, '.feega/boards/home/frame.from-github.png')).toEqual(theirs);
  });

  it('merges a board changed in Cloud with another board added on GitHub', async () => {
    const { gh, cloudWork, open, text } = await world();
    const saved = await cloudWork({ [BOARD]: '{"cards":2}\n' });
    const pushed = gh.push({ '.feega/boards/pricing/board.json': '{"cards":5}\n' });

    const start = await open(saved, pushed);

    expect(text(start.resumeSha!, BOARD)).toBe('{"cards":2}\n');
    expect(text(start.resumeSha!, '.feega/boards/pricing/board.json')).toBe('{"cards":5}\n');
  });

  it('moves the autosave ref to the merged commit and records the new base', async () => {
    const { gh, store, cloudWork, open } = await world();
    const saved = await cloudWork({ 'a.txt': 'mine\n' });
    const pushed = gh.push({ 'b.txt': 'theirs\n' });

    const start = await open(saved, pushed);
    const kept = (await store.get('p1'))!;

    expect(gh.head(REF)).toBe(start.resumeSha);
    expect(kept.baseSha).toBe(pushed);
    expect(kept.lastSha).toBe(start.resumeSha);
    expect(kept.clashes).toEqual([]);
  });

  it('records the clashes so the person can be told', async () => {
    const { gh, store, cloudWork, open } = await world();
    const saved = await cloudWork({ 'a.txt': 'mine\n' });
    const pushed = gh.push({ 'a.txt': 'theirs\n' });

    await open(saved, pushed);

    expect((await store.get('p1'))!.clashes).toEqual([{ path: 'a.txt', copy: 'a.from-github.txt', what: Clashed.BothChanged }]);
  });

  it('falls back to the saved work on the old base when GitHub fails midway', async () => {
    const { gh, cloudWork, open, base } = await world();
    const saved = await cloudWork({ 'a.txt': 'mine\n' });
    const pushed = gh.push({ 'b.txt': 'theirs\n' });
    gh.fail.baseEntries = true;

    expect(await open(saved, pushed)).toEqual({ sha: base, resumeSha: saved.lastSha, clashes: [] });
  });
});
