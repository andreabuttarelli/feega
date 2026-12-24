import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Keep } from '../../../packages/carry-on/src/bring-in';
import { Sent } from '../../../packages/carry-on/src/carry';
import { Consent } from '../../../packages/carry-on/src/consent';
import type { CarryApi, NewerWire } from '../../../packages/carry-on/src/host';
import { realRepo, type RealRepo } from '../../../packages/carry-on/src/testing/real-repo';
import { carrySession, type CarryView } from './carry-session';
import { execGit } from './review-link';

const TUESDAY = Date.UTC(2026, 11, 22, 12, 0, 0);
const SETTLE_TRIES = 500;
const repos: RealRepo[] = [];

afterEach(() => repos.splice(0).forEach((repo) => repo.discard()));

function world(options: { enabled?: boolean; newer?: (base: string) => NewerWire | null } = {}) {
  const { enabled = true, newer = () => null } = options;
  const repo = realRepo({ 'a.txt': 'a\n' });
  repos.push(repo);
  const base = repo.sync(['rev-parse', 'HEAD']).trim();
  const views: CarryView[] = [];
  const calls: string[] = [];
  const api: CarryApi = {
    snapshot: async () => (calls.push('snapshot'), { sent: Sent.Saved, notice: null }),
    newer: async () => (calls.push('newer'), newer(base))
  };
  const session = carrySession({ api, enabled: () => enabled, launcher: repo.dir, workspace: () => repo.dir, projectId: () => 'p1', git: execGit, post: (view) => views.push(view) });
  const latest = () => views[views.length - 1];
  const ready = () => (options.newer ? latest()?.offer : latest());
  const settle = async () => {
    session.start();
    for (let tries = 0; !ready() && tries < SETTLE_TRIES; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  };

  return { repo, base, session, views, calls, latest, settle };
}

describe('the carry-on of a project, as the editor shows it', () => {
  it('does nothing while the setting is off', async () => {
    const { session, views, calls } = world({ enabled: false });

    session.start();
    await new Promise((resolve) => setTimeout(resolve, 200));
    session.stop();

    expect(views).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('asks once, in one sentence, before anything is carried', async () => {
    const { session, latest, settle } = world();

    await settle();
    session.stop();

    expect(latest().consent).toBe(Consent.Unasked);
    expect(latest().ask).toContain('Feega can keep a copy of your work');
  });

  it('stops asking after the answer, and remembers it for the project', async () => {
    const { repo, session, latest, settle } = world();
    await settle();

    await session.answer(Consent.On);
    session.stop();

    expect(latest()).toMatchObject({ consent: Consent.On, ask: null });
    expect(readFileSync(join(repo.dir, '.git', 'feega-carry-consent.json'), 'utf8')).toContain('"on"');
  });

  it('offers work done elsewhere, brings it in on a yes, and takes it back on an undo', async () => {
    const wire = (base: string): NewerWire => ({ from: 'Cloud', atMs: TUESDAY, base, files: [{ path: 'a.txt', mode: '100644', base64: Buffer.from('cloud\n').toString('base64') }] });
    const { repo, session, latest, settle } = world({ newer: wire });
    await settle();
    expect(latest().offer).toMatchObject({ from: 'Cloud', paths: ['a.txt'], summary: '1 file' });

    await session.bring();

    expect(latest()).toMatchObject({ offer: null, brought: { sentences: ['a.txt changed in Cloud.'] } });
    expect(readFileSync(join(repo.dir, 'a.txt'), 'utf8')).toBe('cloud\n');

    await session.undo();
    session.stop();

    expect(latest().brought).toBeNull();
    expect(readFileSync(join(repo.dir, 'a.txt'), 'utf8')).toBe('a\n');
  });

  it('does not ask again in the same session after not now', async () => {
    const { session, latest } = world({});
    await session.look();
    expect(latest().ask).not.toBeNull();

    session.dismiss();
    await session.look();
    session.stop();

    expect(latest().ask).toBeNull();
  });

  it('keeps one of two versions of a file changed in both places, and shows no clash after', async () => {
    const wire = (base: string): NewerWire => ({ from: 'Cloud', atMs: TUESDAY, base, files: [{ path: 'a.txt', mode: '100644', base64: Buffer.from('cloud\n').toString('base64') }] });
    const { repo, session, latest, settle } = world({ newer: wire });
    repo.write('a.txt', 'here\n');
    await settle();
    await session.bring();
    expect(latest().brought?.clashes.map(({ path, copy, here, there }) => ({ path, copy, here: here.lines, there: there.lines }))).toEqual([{ path: 'a.txt', copy: 'a.from-cloud.txt', here: ['here'], there: ['cloud'] }]);

    await session.keep('a.txt', 'a.from-cloud.txt', Keep.There);
    session.stop();

    expect(latest().brought?.clashes).toEqual([]);
    expect(readFileSync(join(repo.dir, 'a.txt'), 'utf8')).toBe('cloud\n');
  });

  it('puts the offer off without touching a file', async () => {
    const wire = (base: string): NewerWire => ({ from: 'Cloud', atMs: TUESDAY, base, files: [{ path: 'a.txt', mode: '100644', base64: Buffer.from('cloud\n').toString('base64') }] });
    const { repo, session, latest, settle } = world({ newer: wire });
    await settle();

    session.later();
    session.stop();

    expect(latest().offer).toBeNull();
    expect(readFileSync(join(repo.dir, 'a.txt'), 'utf8')).toBe('a\n');
  });
});
