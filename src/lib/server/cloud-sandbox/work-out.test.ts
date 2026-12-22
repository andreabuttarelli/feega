import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { memorySaved } from './autosave';
import { SaveOutcome } from './save-out';
import { saveWorkOut, type WorkOutContext } from './work-out';
import { fakeBox } from './testing/fake-box';
import { fakeGithub } from './testing/fake-github-write';

const NOW = Date.UTC(2026, 11, 22);
const FILES = { 'a.txt': 'one' };
const shaOf = (text: string) => createHash('sha1').update(Buffer.from(text)).digest('hex');

function world() {
  const box = fakeBox(FILES);
  const gh = fakeGithub();
  const store = memorySaved();
  const ctx = (over: Partial<WorkOutContext> = {}): WorkOutContext => ({
    run: box.run,
    gh: { ...gh, baseEntries: async () => [{ path: 'a.txt', mode: '100644', sha: shaOf('one') }] },
    store,
    project: { id: 'p1', orgId: 'org-1', repo: 'acme/site', baseSha: 'base0', name: 'site' },
    nowMs: NOW,
    pull: false,
    ...over
  });

  return { box, gh, store, ctx };
}

describe('saving the work out for real', () => {
  it('writes the visible branch and records it with the last sha', async () => {
    const { box, store, ctx } = world();
    box.edit('a.txt', 'two');
    const result = await saveWorkOut(ctx());
    const saved = await store.get('p1');

    expect(result.outcome).toBe(SaveOutcome.Saved);
    expect(saved?.visible?.branch).toMatch(/^feega\/site-20261222-/);
    expect(saved?.lastSha).toBe(saved?.visible?.sha);
  });

  it('adds to the same branch the second time', async () => {
    const { box, gh, store, ctx } = world();
    box.edit('a.txt', 'two');
    await saveWorkOut(ctx());
    box.edit('a.txt', 'three');
    await saveWorkOut(ctx());
    const saved = await store.get('p1');

    expect([...gh.refs.keys()].filter((ref) => ref.startsWith('feega/'))).toEqual([saved?.visible?.branch]);
    expect(gh.commits).toHaveLength(2);
  });

  it('says nothing to save when the files match the repository', async () => {
    const { ctx } = world();

    expect((await saveWorkOut(ctx())).outcome).toBe(SaveOutcome.Nothing);
  });

  it('refuses, writing nothing, when files are too big', async () => {
    const { box, gh, ctx } = world();
    box.edit('a.txt', 'two');
    const sized = async (script: string) => (script.includes('--batch-check') ? `${shaOf('two')} 99999999` : box.run(script));
    const result = await saveWorkOut(ctx({ run: sized }));

    expect(result).toMatchObject({ outcome: SaveOutcome.TooBig });
    expect(gh.commits).toEqual([]);
  });

  it('keeps held-back secrets out of the commit and still saves the rest', async () => {
    const { box, gh, store, ctx } = world();
    box.edit('a.txt', 'two');
    box.edit('.env', 'KEY=1');
    await saveWorkOut(ctx());

    expect((gh.trees[0].entries as { path: string }[]).map((entry) => entry.path)).toEqual(['a.txt']);
    expect((await store.get('p1'))?.held).toEqual([{ path: '.env', reason: 'env-file' }]);
  });

  it('opens a pull request when asked', async () => {
    const { box, gh, ctx } = world();
    box.edit('a.txt', 'two');
    await saveWorkOut(ctx({ pull: true }));

    expect(gh.pulls).toHaveLength(1);
  });

  it('opens the pull request from the saved branch when the tree already matches it, and keeps the resume point', async () => {
    const { box, gh, store, ctx } = world();
    box.edit('a.txt', 'two');
    await saveWorkOut(ctx());
    await store.put('p1', { ...(await store.get('p1'))!, lastSha: 'c0de00ff' });
    const before = await store.get('p1');
    box.edit('a.txt', 'one');
    const result = await saveWorkOut(ctx({ pull: true }));
    const after = await store.get('p1');

    expect(result).toMatchObject({ outcome: SaveOutcome.Saved, pullUrl: 'https://github.com/acme/site/pull/1' });
    expect(after?.lastSha).toBe(before?.lastSha);
    expect(after?.visible).toEqual({ ...before?.visible, pullUrl: 'https://github.com/acme/site/pull/1' });
    expect(gh.pulls).toHaveLength(1);
  });
});
