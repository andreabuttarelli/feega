import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Do, bringIn, undoBringIn } from '../../../../packages/carry-on/src/bring-in';
import { payloadOf } from '../../../../packages/carry-on/src/payload';
import { carryRefOf } from '../../../../packages/carry-on/src/ref';
import { snapshotOf } from '../../../../packages/carry-on/src/snapshot';
import { realRepo, type RealRepo } from '../../../../packages/carry-on/src/testing/real-repo';
import { saveCarry } from '../carry-on/save';
import { autosaveRefOf, memorySaved } from './autosave';
import { startPointOf } from './start-point';
import { gitGithub, type GitHub } from './testing/git-github';
import { Visibility } from './visibility';

const REPO = 'acme/site';
const BOARD = '.feega/boards/home/board.json';
const PERSON = '3f2a9c10-aaaa-4bbb-8ccc-123456789abc';
const PROJECT = { id: 'p1', orgId: 'org-1', repo: REPO, name: 'Site' };
const NOW = Date.UTC(2026, 11, 23, 20, 0, 0);
const CLOUD_FETCH = 'refs/feega/from-cloud';

const hubs: GitHub[] = [];
const repos: RealRepo[] = [];

afterEach(() => {
  repos.splice(0).forEach((repo) => repo.discard());
  hubs.splice(0).forEach((hub) => hub.discard());
});

const board = (...cards: string[]) => `${JSON.stringify({ name: 'Home', cards: cards.map((id) => ({ id, text: id })) })}\n`;

const cardsOf = (repo: RealRepo) => (JSON.parse(readFileSync(join(repo.dir, BOARD), 'utf8')) as { cards: { id: string }[] }).cards.map((card) => card.id);

const textOf = (repo: RealRepo, path: string) => readFileSync(join(repo.dir, path), 'utf8');

function world() {
  const hub = gitGithub();
  hubs.push(hub);
  const base = hub.push({ 'index.html': 'old\n', 'src/app.ts': 'one\n', [BOARD]: board('x') });
  const store = memorySaved();
  const gh = { ...hub, visibility: async () => Visibility.Private };

  const computer = (place: string) => {
    const repo = realRepo();
    repos.push(repo);
    repo.sync(['fetch', '-q', hub.dir, 'main']);
    repo.sync(['checkout', '-q', '-B', 'main', 'FETCH_HEAD']);

    return {
      repo,
      place,
      sendWork: async () => {
        const { tree } = await snapshotOf(repo.git, { previousTree: null });
        await saveCarry(gh, { repo: REPO, ref: carryRefOf({ person: PERSON, place }), body: await payloadOf(repo.git, { project: PROJECT.id, place, base, tree }) });

        return tree;
      }
    };
  };

  const openInCloud = async () => {
    const start = await startPointOf({ gh: hub, store, project: PROJECT, saved: (await store.get(PROJECT.id)) ?? null, headSha: base, person: PERSON, nowMs: NOW });
    const saved = (await store.get(PROJECT.id))!;

    return { start, ref: saved.ref };
  };

  const editInCloud = async (ref: string, parent: string, files: Record<string, string>) => {
    const entries = await Promise.all(Object.entries(files).map(async ([path, text]) => ({ path, mode: '100644', type: 'blob' as const, sha: await hub.blob(REPO, Buffer.from(text).toString('base64')) })));
    const tree = await hub.tree(REPO, await hub.baseTree(REPO, parent), entries);
    const sha = await hub.commit(REPO, { message: 'Cloud autosave', tree, parent });
    await hub.moveRef(REPO, ref, sha);
    const saved = (await store.get(PROJECT.id))!;
    await store.put(PROJECT.id, { ...saved, lastSha: sha });

    return sha;
  };

  const fetchCloud = (repo: RealRepo, ref: string) => repo.sync(['fetch', '-q', hub.dir, `+${ref}:${CLOUD_FETCH}`]);

  const bring = (repo: RealRepo, from: string, incoming: string) => bringIn({ git: repo.git, cwd: repo.dir, base: from, incoming, from: 'Cloud', nowMs: NOW });

  return { hub, base, store, computer, openInCloud, editInCloud, fetchCloud, bring };
}

describe('work that follows a person across two computers and Cloud', () => {
  it('work on A, open in Cloud, edit there, and back on A it all arrives, with an undo', async () => {
    const { computer, openInCloud, editInCloud, fetchCloud, bring } = world();
    const a = computer('laptop-0001');
    a.repo.write('index.html', 'new on A\n');
    a.repo.write(BOARD, board('x', 'from-a'));
    const carried = await a.sendWork();

    const { start, ref } = await openInCloud();
    expect(start.resumeSha).toBeTruthy();
    const cloud = await editInCloud(ref, start.resumeSha!, { [BOARD]: board('x', 'from-a', 'from-cloud'), 'src/app.ts': 'two\n', 'src/new.ts': 'made in Cloud\n' });
    fetchCloud(a.repo, ref);

    const done = await bring(a.repo, carried, cloud);

    expect(textOf(a.repo, 'index.html')).toBe('new on A\n');
    expect(cardsOf(a.repo)).toEqual(['x', 'from-a', 'from-cloud']);
    expect(textOf(a.repo, 'src/app.ts')).toBe('two\n');
    expect(textOf(a.repo, 'src/new.ts')).toBe('made in Cloud\n');
    expect(done.items.every((item) => item.do === Do.Write)).toBe(true);

    await undoBringIn({ git: a.repo.git, cwd: a.repo.dir, undoRef: done.undoRef! });

    expect(cardsOf(a.repo)).toEqual(['x', 'from-a']);
    expect(textOf(a.repo, 'src/app.ts')).toBe('one\n');
    expect(existsSync(join(a.repo.dir, 'src/new.ts'))).toBe(false);
  });

  it('then on B, which has nothing of it, everything A and Cloud did arrives', async () => {
    const { base, computer, openInCloud, editInCloud, fetchCloud, bring } = world();
    const a = computer('laptop-0001');
    a.repo.write('index.html', 'new on A\n');
    await a.sendWork();
    const { start, ref } = await openInCloud();
    const cloud = await editInCloud(ref, start.resumeSha!, { 'src/new.ts': 'made in Cloud\n' });
    const b = computer('desktop-0002');
    fetchCloud(b.repo, ref);

    const done = await bring(b.repo, base, cloud);

    expect(textOf(b.repo, 'index.html')).toBe('new on A\n');
    expect(textOf(b.repo, 'src/new.ts')).toBe('made in Cloud\n');
    expect(done.items.map((item) => item.do)).toEqual([Do.Write, Do.Write]);
  });

  it('keeps both when the same file changed on A after it was sent and in Cloud', async () => {
    const { computer, openInCloud, editInCloud, fetchCloud, bring } = world();
    const a = computer('laptop-0001');
    a.repo.write(BOARD, board('x', 'from-a'));
    const carried = await a.sendWork();
    const { start, ref } = await openInCloud();
    const cloud = await editInCloud(ref, start.resumeSha!, { 'index.html': 'cloud\n', [BOARD]: board('x', 'from-a', 'from-cloud') });
    fetchCloud(a.repo, ref);
    a.repo.write('index.html', 'again on A\n');
    a.repo.write(BOARD, board('x', 'from-a', 'later-on-a'));

    const done = await bring(a.repo, carried, cloud);

    expect(textOf(a.repo, 'index.html')).toBe('again on A\n');
    expect(textOf(a.repo, 'index.from-cloud.html')).toBe('cloud\n');
    expect(cardsOf(a.repo)).toEqual(['x', 'from-a', 'later-on-a', 'from-cloud']);
    expect(done.items.map((item) => [item.path, item.do]).sort()).toEqual([[BOARD, Do.Merge], ['index.html', Do.Side]]);
  });

  it('shares the autosave ref with Cloud, so nothing of A is lost when Cloud saves again', async () => {
    const { hub, computer, openInCloud, editInCloud } = world();
    const a = computer('laptop-0001');
    a.repo.write('index.html', 'new on A\n');
    await a.sendWork();
    const { start, ref } = await openInCloud();

    const cloud = await editInCloud(ref, start.resumeSha!, { 'src/new.ts': 'x\n' });

    expect(ref).toBe(autosaveRefOf(PROJECT));
    expect(hub.show(cloud, 'index.html')?.toString()).toBe('new on A\n');
  });
});
