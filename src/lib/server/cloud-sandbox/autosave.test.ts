import { describe, expect, it } from 'vitest';
import { MAX_GAP_MS, QUIET_MS, TICK_MS, Urgency, Verdict, autosaveTick, freshAutosave, memorySaved, observe, resumeShaOf, BACKOFF_BASE_MS, type SavedWork, type TickContext } from './autosave';
import { Clashed } from './clash';
import { GithubRefusal, GithubRefused } from './save-out';
import { fakeBox } from './testing/fake-box';
import { fakeGithub } from './testing/fake-github-write';

const T0 = Date.UTC(2026, 11, 22, 10, 0, 0);
const BASE_FILES = { 'a.txt': 'one', 'b.txt': 'two' };

describe('when to autosave', () => {
  it('sends nothing while nothing changed', () => {
    const state = freshAutosave('tree0', T0);

    expect(observe(state, 'tree0', T0 + 10 * MAX_GAP_MS).verdict).toBe(Verdict.Idle);
  });

  it('waits while the person is still changing things, then saves once it is quiet', () => {
    let state = freshAutosave('tree0', T0);
    state = observe(state, 'tree1', T0 + 1_000).state;

    expect(observe(state, 'tree1', T0 + QUIET_MS - 1).verdict).toBe(Verdict.Wait);
    expect(observe(state, 'tree1', T0 + 1_000 + QUIET_MS).verdict).toBe(Verdict.Save);
  });

  it('saves a change that has not been quiet yet when the machine says things settled', () => {
    const state = observe(freshAutosave('tree0', T0), 'tree1', T0 + 1_000).state;

    expect(observe(state, 'tree1', T0 + 2_000, Urgency.Now).verdict).toBe(Verdict.Save);
  });

  it('still waits out a backoff after a refusal, although the machine says things settled', () => {
    const state = { ...freshAutosave('tree0', T0), retryAtMs: T0 + 30_000 };

    expect(observe(state, 'tree1', T0 + 2_000, Urgency.Now).verdict).toBe(Verdict.Wait);
  });

  it('saves at the latest when the gap runs out although changes go on', () => {
    let state = freshAutosave('tree0', T0);
    let verdict = Verdict.Idle;

    for (let now = T0; now <= T0 + MAX_GAP_MS && verdict !== Verdict.Save; now += 10_000) {
      ({ state, verdict } = observe(state, `tree-${now}`, now));
    }

    expect(verdict).toBe(Verdict.Save);
  });

  it('backs off after a failure and waits for the retry time', () => {
    let state = freshAutosave('tree0', T0);
    state = observe(state, 'tree1', T0).state;
    state = { ...state, failures: 1, retryAtMs: T0 + QUIET_MS + BACKOFF_BASE_MS };

    expect(observe(state, 'tree1', T0 + QUIET_MS).verdict).toBe(Verdict.Wait);
    expect(observe(state, 'tree1', T0 + QUIET_MS + BACKOFF_BASE_MS).verdict).toBe(Verdict.Save);
  });
});

function world() {
  const box = fakeBox(BASE_FILES);
  const gh = fakeGithub();
  const store = memorySaved();
  const busy = new Set<string>();
  const ctx = (nowMs: number): TickContext => ({ run: box.run, gh: { ...gh, baseEntries: async () => baseEntries() }, store, busy, nowMs, project: { id: 'p1', orgId: 'org-1', repo: 'acme/site', baseSha: 'base0', name: 'Shop front' } });
  const baseEntries = () => Object.entries(BASE_FILES).map(([path, text]) => ({ path, mode: '100644', sha: shaOf(text) }));

  return { box, gh, store, busy, ctx };
}

import { createHash } from 'node:crypto';
const shaOf = (text: string) => createHash('sha1').update(Buffer.from(text)).digest('hex');

describe('the autosave tick', () => {
  it('moves one ref outside refs/heads and never touches a branch', async () => {
    const { box, gh, ctx } = world();
    await autosaveTick(ctx(T0));
    box.edit('a.txt', 'changed');
    await autosaveTick(ctx(T0 + TICK_MS));
    await autosaveTick(ctx(T0 + TICK_MS + QUIET_MS));

    expect([...gh.refs.keys()].every((ref) => ref.startsWith('refs/feega/autosave/'))).toBe(true);
    expect(gh.moves).toHaveLength(1);
  });

  it('keeps one commit on the base however many times it saves', async () => {
    const { box, gh, ctx } = world();
    await autosaveTick(ctx(T0));
    let now = T0;

    for (let edit = 0; edit < 6; edit++) {
      box.edit('a.txt', `v${edit}`);
      now += TICK_MS;
      await autosaveTick(ctx(now));
      now += QUIET_MS + TICK_MS;
      await autosaveTick(ctx(now));
    }

    expect(gh.moves.length).toBeGreaterThan(3);
    expect(new Set(gh.commits.map((commit) => commit.parent))).toEqual(new Set(['base0']));
  });

  it('does not send a second save when nothing changed in between', async () => {
    const { box, gh, ctx } = world();
    await autosaveTick(ctx(T0));
    box.edit('a.txt', 'x');
    await autosaveTick(ctx(T0 + TICK_MS));
    await autosaveTick(ctx(T0 + TICK_MS + QUIET_MS));
    const before = gh.moves.length;
    await autosaveTick(ctx(T0 + 3 * TICK_MS + QUIET_MS));
    await autosaveTick(ctx(T0 + 10 * TICK_MS + QUIET_MS));

    expect(gh.moves.length).toBe(before);
  });

  it('runs one save at a time', async () => {
    const { box, ctx, busy } = world();
    await autosaveTick(ctx(T0));
    box.edit('a.txt', 'x');
    busy.add('p1');

    expect(await autosaveTick(ctx(T0 + QUIET_MS + TICK_MS))).toBe(Verdict.Wait);
  });

  it('holds back an env file and says so in the saved state', async () => {
    const { box, store, ctx } = world();
    await autosaveTick(ctx(T0));
    box.edit('.env', 'SECRET=1');
    box.edit('a.txt', 'ok');
    await autosaveTick(ctx(T0 + TICK_MS));
    await autosaveTick(ctx(T0 + TICK_MS + QUIET_MS));

    expect((await store.get('p1'))?.held).toEqual([{ path: '.env', reason: 'env-file' }]);
  });

  it('records a failure with a backoff and tries again later', async () => {
    const { box, gh, store, ctx } = world();
    await autosaveTick(ctx(T0));
    box.edit('a.txt', 'x');
    const failing = { ...gh, moveRef: async () => Promise.reject(new Error('boom')) };
    const context = (now: number): TickContext => ({ ...ctx(now), gh: { ...failing, baseEntries: async () => [] } });
    await autosaveTick(context(T0 + TICK_MS));
    await autosaveTick(context(T0 + TICK_MS + QUIET_MS));

    const saved = await store.get('p1');
    expect(saved?.autosave.failures).toBe(1);
    expect(saved?.autosave.retryAtMs).toBeGreaterThan(T0 + TICK_MS + QUIET_MS);
  });
});

describe('what the autosave says when GitHub refuses', () => {
  it('records the refusal as a code the page can turn into words', async () => {
    const { box, gh, store, ctx } = world();
    await autosaveTick(ctx(T0));
    box.edit('a.txt', 'x');
    const refusing = { ...gh, moveRef: async () => Promise.reject(new GithubRefused(GithubRefusal.NoWrite)) };
    const context = (now: number): TickContext => ({ ...ctx(now), gh: { ...refusing, baseEntries: async () => [] } });
    await autosaveTick(context(T0 + TICK_MS));
    await autosaveTick(context(T0 + TICK_MS + QUIET_MS));

    expect((await store.get('p1'))?.lastError).toBe('no-write');
  });
});

describe('a machine killed without warning', () => {
  it('loses at most the quiet time plus one tick after the person stops, and reopens from the last save', async () => {
    const { box, gh, store, ctx } = world();
    await autosaveTick(ctx(T0));
    box.edit('a.txt', 'finished sentence');
    const editedAt = T0 + 5_000;
    let now = editedAt;
    let savedAt = 0;

    for (; now < editedAt + 10 * 60_000; now += TICK_MS) {
      const before = gh.moves.length;
      await autosaveTick(ctx(now));
      if (gh.moves.length > before) {
        savedAt = now;
        break;
      }
    }

    expect(savedAt - editedAt).toBeLessThanOrEqual(QUIET_MS + 2 * TICK_MS);
    const saved = await store.get('p1');
    const ref = [...gh.refs.entries()].find(([name]) => name.startsWith('refs/feega/autosave/'))!;
    expect(resumeShaOf(saved, 'base0')).toBe(ref[1]);
    expect([...gh.blobs.values()]).toContain(Buffer.from('finished sentence').toString('base64'));
  });

  it('loses at most the maximum gap plus one tick while the person keeps typing', async () => {
    const { box, gh, ctx } = world();
    await autosaveTick(ctx(T0));
    let worst = 0;
    let lastSave = T0;

    for (let now = T0 + 10_000; now < T0 + 30 * 60_000; now += 10_000) {
      box.edit('a.txt', `typing ${now}`);
      if (now % TICK_MS === 0) {
        const before = gh.moves.length;
        await autosaveTick(ctx(now));
        lastSave = gh.moves.length > before ? now : lastSave;
      }
      worst = Math.max(worst, now - lastSave);
    }

    expect(worst).toBeLessThanOrEqual(MAX_GAP_MS + TICK_MS);
  });
});

describe('what a tick remembers about a reopen', () => {
  const clash = { path: 'a.txt', copy: 'a.from-github.txt', what: Clashed.BothChanged };

  const previous = (): SavedWork => ({ orgId: 'org-1', baseSha: 'old', autosave: freshAutosave(null, T0), ref: '', lastSha: null, held: [], lastError: null, clashes: [clash] });

  it('records the base the machine really started from, although it saved nothing', async () => {
    const { store, ctx } = world();
    await store.put('p1', previous());

    await autosaveTick(ctx(T0));

    expect((await store.get('p1'))!.baseSha).toBe('base0');
  });

  it('keeps a clash while its copy of the other version is still in the machine', async () => {
    const { box, store, ctx } = world();
    await store.put('p1', previous());
    box.edit('a.from-github.txt', 'theirs');
    await autosaveTick(ctx(T0));
    box.edit('a.txt', 'mine');
    await autosaveTick(ctx(T0 + TICK_MS));
    await autosaveTick(ctx(T0 + TICK_MS + QUIET_MS));

    expect((await store.get('p1'))!.clashes).toEqual([clash]);
  });

  it('forgets a clash once the copy is gone', async () => {
    const { box, store, ctx } = world();
    await store.put('p1', previous());
    await autosaveTick(ctx(T0));
    box.edit('a.txt', 'mine');
    await autosaveTick(ctx(T0 + TICK_MS));
    await autosaveTick(ctx(T0 + TICK_MS + QUIET_MS));

    expect((await store.get('p1'))!.clashes).toEqual([]);
  });
});
