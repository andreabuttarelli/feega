import { describe, expect, it } from 'vitest';
import { GithubRefusal, SaveOutcome, saveWork, type Change, type SaveAsk } from './save-out';
import { fakeGithub } from './testing/fake-github-write';

const BASE = 'base0';
const NOW = Date.UTC(2026, 11, 22);

const written = (path: string, text: string, mode: '100644' | '100755' = '100644'): Change => ({ path, mode, base64: Buffer.from(text).toString('base64') });

function ask(over: Partial<SaveAsk> = {}): SaveAsk {
  return { repo: 'acme/site', baseSha: BASE, name: 'Shop front', changes: [written('a.txt', 'one')], existing: null, pull: false, nowMs: NOW, ...over };
}

describe('saving the work out', () => {
  it('commits a readable feega branch from the base and never touches the default branch', async () => {
    const gh = fakeGithub();
    const saved = await saveWork(gh, ask());

    expect(saved.outcome).toBe(SaveOutcome.Saved);
    expect(saved.outcome === SaveOutcome.Saved && saved.branch).toMatch(/^feega\/shop-front-20261222-[0-9a-f]{4}$/);
    expect(gh.commits[0].parent).toBe(BASE);
    expect([...gh.refs.keys()]).toHaveLength(1);
    expect(gh.refs.has('main')).toBe(false);
    expect(gh.forced).toBe(0);
  });

  it('sends added, edited and binary files as blobs, keeps the executable bit and deletes with a null sha', async () => {
    const gh = fakeGithub();
    const binary: Change = { path: 'logo.png', mode: '100644', base64: Buffer.from([0, 255, 1, 2]).toString('base64') };
    await saveWork(gh, ask({ changes: [written('run.sh', '#!/bin/sh', '100755'), binary, { path: 'old.txt', deleted: true }] }));

    const entries = gh.trees[0].entries as { path: string; mode: string; sha: string | null }[];
    expect(entries.find((entry) => entry.path === 'run.sh')?.mode).toBe('100755');
    expect(entries.find((entry) => entry.path === 'old.txt')?.sha).toBeNull();
    expect(gh.blobs.get(entries.find((entry) => entry.path === 'logo.png')!.sha!)).toBe(binary.base64);
  });

  it('records a rename as a delete and an add', async () => {
    const gh = fakeGithub();
    await saveWork(gh, ask({ changes: [{ path: 'old.txt', deleted: true }, written('new.txt', 'same')] }));

    expect((gh.trees[0].entries as { path: string }[]).map((entry) => entry.path).sort()).toEqual(['new.txt', 'old.txt']);
  });

  it('adds a commit on the branch it saved before, without forcing', async () => {
    const gh = fakeGithub();
    const first = await saveWork(gh, ask());
    if (first.outcome !== SaveOutcome.Saved) {
      throw new Error('first save failed');
    }

    const second = await saveWork(gh, ask({ existing: { branch: first.branch, sha: first.sha } }));

    expect(second.outcome).toBe(SaveOutcome.Saved);
    expect(gh.commits[1].parent).toBe(first.sha);
    expect(gh.refs.get(first.branch)).toBe('c0de0002');
  });

  it('says nothing was saved when there is nothing to save', async () => {
    const gh = fakeGithub();

    expect((await saveWork(gh, ask({ changes: [] }))).outcome).toBe(SaveOutcome.Nothing);
    expect(gh.commits).toEqual([]);
  });

  it('opens the pull request only when asked, against the default branch', async () => {
    const quiet = fakeGithub();
    await saveWork(quiet, ask());
    const asked = fakeGithub('trunk');
    const saved = await saveWork(asked, ask({ pull: true }));

    expect(quiet.pulls).toEqual([]);
    expect(asked.pulls[0].base).toBe('trunk');
    expect(saved.outcome === SaveOutcome.Saved && saved.pullUrl).toBe('https://github.com/acme/site/pull/1');
  });

  it('keeps the branch and says so when only the pull request fails', async () => {
    const gh = fakeGithub();
    gh.refuse.pull = GithubRefusal.Other;
    const saved = await saveWork(gh, ask({ pull: true }));

    expect(saved.outcome === SaveOutcome.Saved && saved.pullUrl).toBeNull();
    expect(saved.outcome === SaveOutcome.Saved && saved.pullError).toMatch(/pull request/i);
  });

  it('gives the pull request that is already open instead of failing', async () => {
    const gh = fakeGithub();
    const first = await saveWork(gh, ask({ pull: true }));
    const branch = first.outcome === SaveOutcome.Saved ? first.branch : '';
    const again = await saveWork(gh, ask({ pull: true, existing: { branch, sha: 'c0de0001', pullUrl: null } }));

    expect(again.outcome === SaveOutcome.Saved && again.pullUrl).toBe('https://github.com/acme/site/pull/1');
    expect(again.outcome === SaveOutcome.Saved && again.pullError).toBeNull();
    expect(gh.pulls).toHaveLength(1);
  });

  it('opens the pull request from the saved branch when nothing changed since the last save', async () => {
    const gh = fakeGithub();
    const saved = await saveWork(gh, ask());
    const branch = saved.outcome === SaveOutcome.Saved ? saved.branch : '';
    const commits = gh.commits.length;
    const pulled = await saveWork(gh, ask({ pull: true, changes: [], existing: { branch, sha: 'c0de0001', pullUrl: null } }));

    expect(pulled).toMatchObject({ outcome: SaveOutcome.Saved, branch, sha: 'c0de0001', pullUrl: 'https://github.com/acme/site/pull/1' });
    expect(gh.commits).toHaveLength(commits);
  });

  it('returns the pull request already open when nothing changed either', async () => {
    const gh = fakeGithub();
    await saveWork(gh, ask({ pull: true }));
    const branch = gh.pulls[0].head;
    const again = await saveWork(gh, ask({ pull: true, changes: [], existing: { branch, sha: 'c0de0001', pullUrl: 'https://github.com/acme/site/pull/1' } }));

    expect(again).toMatchObject({ outcome: SaveOutcome.Saved, pullUrl: 'https://github.com/acme/site/pull/1' });
    expect(gh.pulls).toHaveLength(1);
  });

  it('has no pull request to open when nothing was ever saved', async () => {
    expect((await saveWork(fakeGithub(), ask({ pull: true, changes: [] }))).outcome).toBe(SaveOutcome.Nothing);
  });

  it.each([
    [GithubRefusal.NoWrite, SaveOutcome.NoWrite, /write/i],
    [GithubRefusal.Protected, SaveOutcome.Protected, /protected/i],
    [GithubRefusal.Other, SaveOutcome.Failed, /GitHub/]
  ])('says %s plainly and saves nothing', async (refusal, outcome, words) => {
    const gh = fakeGithub();
    gh.refuse.create = refusal;
    const saved = await saveWork(gh, ask());

    expect(saved.outcome).toBe(outcome);
    expect(saved.outcome !== SaveOutcome.Saved && saved.message).toMatch(words);
  });

  it('says the branch moved when it is no longer a fast forward', async () => {
    const gh = fakeGithub();
    gh.refuse.update = GithubRefusal.Moved;
    const saved = await saveWork(gh, ask({ existing: { branch: 'feega/x-1', sha: 'c0' } }));

    expect(saved.outcome).toBe(SaveOutcome.Moved);
    expect(gh.forced).toBe(0);
  });

  it('refuses an existing branch that is not a feega branch', async () => {
    const gh = fakeGithub();
    const saved = await saveWork(gh, ask({ existing: { branch: 'main', sha: 'c0' } }));

    expect(saved.outcome).toBe(SaveOutcome.Failed);
    expect(gh.commits).toEqual([]);
  });
});
