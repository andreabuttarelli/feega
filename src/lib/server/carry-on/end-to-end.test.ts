import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, user: { id: '3f2a9c10-aaaa-4bbb-8ccc-123456789abc' } }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: mocks.user, orgId: 'org-1' } })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { cloudApi } from '../../../../inspect/src/host/cloud-api';
import { carrySession, type CarryView } from '../../../../inspect/src/host/carry-session';
import { execGit } from '../../../../inspect/src/host/review-link';
import { Consent } from '../../../../packages/carry-on/src/consent';
import { realRepo, type RealRepo } from '../../../../packages/carry-on/src/testing/real-repo';
import { emptySaved, memorySaved } from '../cloud-sandbox/autosave';
import { memoryCopies } from '../cloud-sandbox/copy';
import { gitGithub, type GitHub } from '../cloud-sandbox/testing/git-github';
import { Visibility } from '../cloud-sandbox/visibility';
import { newerHandler, snapshotHandler, type CarryServer } from './handlers';

const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const BOARD = '.feega/boards/home/board.json';
const WORKER_FILE = 'carry-worker.mjs';
const POLL_MS = 100;
const POLL_TRIES = 200;

let scratch = '';
const closers: (() => void)[] = [];

beforeAll(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'feega-carry-e2e-'));
  await build({ entryPoints: [join(__dirname, '../../../../packages/carry-on/src/worker-main.ts')], bundle: true, platform: 'node', format: 'esm', outfile: join(scratch, WORKER_FILE), logLevel: 'silent' });
});

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

afterEach(() => closers.splice(0).reverse().forEach((close) => close()));

const until = async (done: () => boolean): Promise<void> => {
  for (let tries = 0; !done() && tries < POLL_TRIES; tries++) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
};

async function listening(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  closers.push(() => server.close());

  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

function world() {
  const hub: GitHub = gitGithub();
  closers.push(() => hub.discard());
  const base = hub.push({ 'index.html': 'old\n', [BOARD]: '{"name":"Home","cards":[{"id":"x"}]}\n' });
  const saved = memorySaved();
  mocks.db = fakeDb({ team_projects: [{ id: PROJECT, org_id: ORG, name: 'shop', repo: 'acme/shop', branch: 'main' }], orgs_members: [{ org_id: ORG, user_id: mocks.user.id, role: 'developer' }] });
  const server: CarryServer = {
    enabled: true,
    hubFor: async () => ({ gh: { ...hub, visibility: async () => Visibility.Private }, port: null }),
    copies: memoryCopies(),
    saved: (id) => saved.get(id),
    allowed: async () => true,
    installUrl: async () => null
  };

  const http = createServer(async (request, response) => {
    const raw = JSON.parse(await new Promise<string>((resolve) => { let text = ''; request.on('data', (chunk) => (text += chunk)); request.on('end', () => resolve(text)); }));
    const handler = request.url?.endsWith('/newer') ? newerHandler : snapshotHandler;
    const answer = await handler({ sessionToken: 'jwt' }, raw, server);
    response.writeHead(answer.status, { 'content-type': 'application/json' });
    response.end(await answer.text());
  });

  const computer = (): RealRepo => {
    const repo = realRepo();
    closers.push(() => repo.discard());
    repo.sync(['remote', 'add', 'origin', hub.dir]);
    repo.sync(['fetch', '-q', 'origin', 'main']);
    repo.sync(['checkout', '-q', '-B', 'main', 'origin/main']);

    return repo;
  };

  return { hub, base, saved, http, computer };
}

describe('the whole way, from a file edited on a computer to the file landing on another', () => {
  it('computer sends over HTTP to the real handler, Cloud works on it, and the computer is offered it back and brings it in', async () => {
    const { hub, base, saved, http, computer } = world();
    const url = await listening(http);
    const repo = computer();
    const views: CarryView[] = [];
    const api = cloudApi({ base: url, token: async () => 'token' }).carry;
    const session = carrySession({ api, enabled: () => true, launcher: scratch, workspace: () => repo.dir, projectId: () => PROJECT, git: execGit, post: (view) => views.push(view) });
    closers.push(() => session.stop());
    await session.look();
    await session.answer(Consent.On);
    const latest = () => views[views.length - 1];
    const carriedRefs: string[] = [];
    const poll = setInterval(() => void hub.matchingRefs!('acme/shop', 'refs/feega/carry/').then((found) => carriedRefs.splice(0, carriedRefs.length, ...found.map((one) => one.ref))), POLL_MS);
    closers.push(() => clearInterval(poll));

    repo.write('index.html', 'edited on the computer\n');
    repo.write(BOARD, '{"name":"Home","cards":[{"id":"x"},{"id":"here"}]}\n');
    await until(() => carriedRefs.length > 0);

    const [carried] = carriedRefs;
    expect(carried).toMatch(/^refs\/feega\/carry\/3f2a9c10-[a-z0-9]{8}$/);
    expect(hub.show(carried, 'index.html')?.toString()).toBe('edited on the computer\n');
    expect(hub.head(`${carried}^`)).toBe(base);

    const cloudBlob = await hub.blob('acme/shop', Buffer.from('{"name":"Home","cards":[{"id":"x"},{"id":"cloud"}]}\n').toString('base64'));
    const cloudTree = await hub.tree('acme/shop', await hub.baseTree('acme/shop', base), [{ path: BOARD, mode: '100644', type: 'blob', sha: cloudBlob }]);
    const cloudTip = await hub.commit('acme/shop', { message: 'Cloud autosave', tree: cloudTree, parent: base });
    await hub.moveRef('acme/shop', 'refs/feega/autosave/shop-33333333', cloudTip);
    await saved.put(PROJECT, { ...emptySaved(ORG, base, Date.now()), baseSha: base, lastSha: cloudTip, ref: 'refs/feega/autosave/shop-33333333' });

    await session.look();

    expect(latest().offer).toMatchObject({ from: 'Cloud', paths: [BOARD], summary: '1 board' });

    await session.bring();

    expect(readFileSync(join(repo.dir, 'index.html'), 'utf8')).toBe('edited on the computer\n');
    expect(JSON.parse(readFileSync(join(repo.dir, BOARD), 'utf8')).cards.map((card: { id: string }) => card.id)).toEqual(['x', 'here', 'cloud']);
    expect(latest().brought?.sentences).toEqual([`${BOARD} changed here and in Cloud. Both changes are joined.`]);
  }, 60_000);
});
