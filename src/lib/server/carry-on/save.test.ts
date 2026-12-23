import { afterEach, describe, expect, it } from 'vitest';
import { payloadOf } from '../../../../packages/carry-on/src/payload';
import { carryRefOf } from '../../../../packages/carry-on/src/ref';
import { HeldReason } from '../../../../packages/carry-on/src/secrets';
import { snapshotOf } from '../../../../packages/carry-on/src/snapshot';
import { realRepo, type RealRepo } from '../../../../packages/carry-on/src/testing/real-repo';
import type { SnapshotBody } from '../../../../packages/carry-on/src/wire';
import { GithubRefusal, GithubRefused } from '../cloud-sandbox/save-out';
import { gitGithub, type GitHub } from '../cloud-sandbox/testing/git-github';
import { Visibility } from '../cloud-sandbox/visibility';
import { CarryRefusal, saveCarry, type CarryGithub } from './save';

const REPO = 'acme/site';
const BOARD = '.feega/boards/home/board.json';
const PERSON = '3f2a9c10-aaaa-4bbb-8ccc-123456789abc';
const PLACE = 'laptop-0001';
const REF = carryRefOf({ person: PERSON, place: PLACE });

const repos: RealRepo[] = [];
const hubs: GitHub[] = [];

afterEach(() => {
  repos.splice(0).forEach((repo) => repo.discard());
  hubs.splice(0).forEach((hub) => hub.discard());
});

async function world(files: Record<string, string> = { 'index.html': 'old\n', 'src/app.ts': 'one\n' }) {
  const repo = realRepo(files);
  repos.push(repo);
  const hub = gitGithub();
  hubs.push(hub);
  hub.push(files);
  const base = hub.head();
  repo.sync(['fetch', '-q', hub.dir, 'main']);
  const gh: CarryGithub = { ...hub, visibility: async () => Visibility.Private };
  const bodyOf = async (): Promise<SnapshotBody> => payloadOf(repo.git, { project: 'p1', place: PLACE, base, tree: (await snapshotOf(repo.git, { previousTree: null })).tree });

  return { repo, hub, gh, base, bodyOf };
}

describe('saving a snapshot a computer sent', () => {
  it('writes one commit on the carry ref, on top of the base, holding the work', async () => {
    const { repo, hub, gh, base, bodyOf } = await world();
    repo.write('index.html', 'new\n');
    repo.write(BOARD, 'board\n');
    repo.remove('src/app.ts');

    const saved = await saveCarry(gh, { repo: REPO, ref: REF, body: await bodyOf() });

    expect(saved).toMatchObject({ ok: true, ref: REF });
    expect(hub.head(REF)).toBe((saved as { sha: string }).sha);
    expect(hub.head(`${REF}^`)).toBe(base);
    expect(hub.paths(REF)).toEqual([BOARD, 'index.html']);
    expect(hub.show(REF, 'index.html')?.toString()).toBe('new\n');
  });

  it('moves the same ref on the next snapshot, never branching off the previous one', async () => {
    const { repo, hub, gh, base, bodyOf } = await world();
    repo.write('a.txt', 'first\n');
    await saveCarry(gh, { repo: REPO, ref: REF, body: await bodyOf() });
    repo.write('a.txt', 'second\n');

    await saveCarry(gh, { repo: REPO, ref: REF, body: await bodyOf() });

    expect(hub.head(`${REF}^`)).toBe(base);
    expect(hub.show(REF, 'a.txt')?.toString()).toBe('second\n');
  });

  it('never touches the branch of the repository', async () => {
    const { repo, hub, gh, base, bodyOf } = await world();
    repo.write('a.txt', 'work\n');

    await saveCarry(gh, { repo: REPO, ref: REF, body: await bodyOf() });

    expect(hub.head('main')).toBe(base);
  });

  it('holds back a secret the computer should not have sent, and says so', async () => {
    const { gh, hub, base } = await world();
    const body: SnapshotBody = { project: 'p1', place: PLACE, base, files: [{ path: '.env', mode: '100644', base64: Buffer.from('A=1\n').toString('base64') }, { path: 'a.txt', mode: '100644', base64: Buffer.from('a\n').toString('base64') }] };

    const saved = await saveCarry(gh, { repo: REPO, ref: REF, body });

    expect(saved).toMatchObject({ ok: true, held: [{ path: '.env', reason: HeldReason.EnvFile }] });
    expect(hub.paths(REF)).toContain('a.txt');
    expect(hub.paths(REF)).not.toContain('.env');
  });

  it('refuses a public repository, and a repository whose visibility it cannot read', async () => {
    const { gh, hub, bodyOf, repo } = await world();
    repo.write('a.txt', 'work\n');
    const body = await bodyOf();

    for (const visibility of [Visibility.Public, Visibility.Unknown]) {
      expect(await saveCarry({ ...gh, visibility: async () => visibility }, { repo: REPO, ref: REF, body })).toEqual({ ok: false, refusal: CarryRefusal.PublicRepo });
    }
    expect(() => hub.head(REF)).toThrow();
  });

  it('says the base is unknown when GitHub does not have the commit the work starts from', async () => {
    const { gh, bodyOf, repo } = await world();
    repo.write('a.txt', 'work\n');
    const body = { ...(await bodyOf()), base: 'b'.repeat(40) };

    expect(await saveCarry({ ...gh, baseTree: async () => { throw new GithubRefused(GithubRefusal.NoWrite, 404); } }, { repo: REPO, ref: REF, body })).toEqual({ ok: false, refusal: CarryRefusal.BaseUnknown });
  });

  it.each([
    [GithubRefusal.NoWrite, CarryRefusal.NoWrite],
    [GithubRefusal.Protected, CarryRefusal.Protected],
    [GithubRefusal.Other, CarryRefusal.Failed]
  ])('maps a GitHub refusal %s on the ref to %s', async (github, carry) => {
    const { gh, bodyOf, repo } = await world();
    repo.write('a.txt', 'work\n');

    const refused = await saveCarry({ ...gh, moveRef: async () => { throw new GithubRefused(github, 403); } }, { repo: REPO, ref: REF, body: await bodyOf() });

    expect(refused).toEqual({ ok: false, refusal: carry });
  });

  it('turns an unexpected failure into a plain refusal, nothing thrown', async () => {
    const { gh, bodyOf, repo } = await world();
    repo.write('a.txt', 'work\n');

    expect(await saveCarry({ ...gh, blob: async () => { throw new Error('socket hang up'); } }, { repo: REPO, ref: REF, body: await bodyOf() })).toEqual({ ok: false, refusal: CarryRefusal.Failed });
  });

  it('refuses a ref outside the carry family', async () => {
    const { gh, bodyOf, repo } = await world();
    repo.write('a.txt', 'work\n');

    expect(await saveCarry(gh, { repo: REPO, ref: 'refs/heads/main', body: await bodyOf() })).toEqual({ ok: false, refusal: CarryRefusal.Failed });
  });
});
