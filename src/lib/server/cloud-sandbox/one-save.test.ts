import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TICK_MS, Urgency, Verdict, autosaveTick, emptySaved, memorySaved, type SavedStore, type SavedWork, type TickContext } from './autosave';
import { Backstop, saveOrCopy, type BackstopDeps } from './backstop';
import { memoryCopies, storedCopyOf } from './copy';
import type { SandboxRow } from './ledger-db';
import { ClaimLost, change, changeAs, underClaim } from './saved-claim';
import { supabaseSaved } from './saved-db';
import { SandboxState } from './states';
import { gitGithub, type GitHub } from './testing/git-github';
import { pgliteDb } from './testing/pglite-db';
import { realBox, type RealBox } from './testing/real-box';
import { Visibility } from './visibility';

const MIGRATIONS = ['20261222140000_cloud_saved_work.sql', '20261222150000_cloud_saved_work_alert.sql', '20261222160000_cloud_saved_work_copy_state.sql', '20261222170000_cloud_saved_work_warned.sql'].map((name) => join(process.cwd(), 'supabase/migrations', name));
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const NOW = Date.UTC(2026, 11, 24, 10);
const MINUTE = 60_000;
const COPY = { path: `${ORG}/${PROJECT}/2.json.gz`, expiresAtMs: NOW + MINUTE };

const STUBS = `
  create schema auth;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table public.orgs (id uuid primary key);
  create table public.team_projects (id uuid primary key, org_id uuid, repo text);
  create function public.auth_org_ids() returns setof uuid language sql stable as $$ select id from public.orgs $$;
  insert into public.orgs values ('${ORG}');
  insert into public.team_projects values ('${PROJECT}', '${ORG}', 'acme/site');
`;

const seed = (): SavedWork => emptySaved(ORG, 'abc123', NOW);

describe('two servers and one saved row, in a database with the real migrations', () => {
  let db: PGlite;
  const server = (): SavedStore => supabaseSaved(pgliteDb(db));

  beforeEach(async () => {
    db = new PGlite();
    await db.exec(STUBS);
    for (const path of MIGRATIONS) {
      await db.exec(readFileSync(path, 'utf8'));
    }
  });

  it.each(['first', 'second'])('a write made from an old look at the row is refused: %s one wins', async (winner) => {
    const [first, second] = [server(), server()];
    await change(first, PROJECT, seed);
    const looks = { first: { store: first, seen: (await first.get(PROJECT))! }, second: { store: second, seen: (await second.get(PROJECT))! } };
    const [wins, loses] = winner === 'first' ? [looks.first, looks.second] : [looks.second, looks.first];

    expect(await wins.store.put(PROJECT, { ...wins.seen, copy: COPY }, wins.seen)).toBe(true);
    expect(await loses.store.put(PROJECT, { ...loses.seen, lastError: 'failed' }, loses.seen)).toBe(false);

    expect(await first.get(PROJECT)).toMatchObject({ copy: { path: COPY.path }, lastError: null });
  });

  it('two changes at once both arrive, on a new row and on an old one', async () => {
    await Promise.all([change(server(), PROJECT, (now) => ({ ...(now ?? seed()), copy: COPY })), change(server(), PROJECT, (now) => ({ ...(now ?? seed()), lastError: 'failed' }))]);
    expect(await server().get(PROJECT)).toMatchObject({ copy: { path: COPY.path }, lastError: 'failed' });

    await Promise.all([change(server(), PROJECT, (now) => ({ ...now!, copy: null })), change(server(), PROJECT, (now) => ({ ...now!, lastError: null }))]);
    expect(await server().get(PROJECT)).toMatchObject({ copy: null, lastError: null });
  });

  const claimed = (work: (claim: { by: string; untilMs: number }) => Promise<string>, waitMs = 0) => underClaim({ store: server(), projectId: PROJECT, seed: seed(), waitMs }, work);

  it('only one of two saves runs, and the claim is gone after it', async () => {
    const ran: string[] = [];
    const slow = (name: string) => async () => (ran.push(name), await new Promise((resolve) => setTimeout(resolve, 150)), name);

    const answers = await Promise.all([claimed(slow('one')), claimed(slow('two'))]);

    expect(ran).toHaveLength(1);
    expect(answers.filter((answer) => answer === null)).toHaveLength(1);
    expect((await server().get(PROJECT))!.claim ?? null).toBeNull();
  });

  it('a claim left behind by a dead server ends by itself, and that server can write nothing if it comes back', async () => {
    const dead = { by: 'dead', untilMs: Date.now() + MINUTE };
    await change(server(), PROJECT, () => ({ ...seed(), claim: dead }));
    expect(await claimed(async () => 'saved')).toBeNull();

    await change(server(), PROJECT, (now) => ({ ...now!, claim: { ...dead, untilMs: Date.now() - 1 } }));
    expect(await claimed(async () => 'saved')).toEqual({ done: 'saved' });
    await expect(changeAs(server(), PROJECT, dead, (now) => ({ ...now, copy: COPY }))).rejects.toBeInstanceOf(ClaimLost);
  });
});

describe('two saves of one project at the same time, on two servers', () => {
  const T0 = Date.now();
  const boxes: RealBox[] = [];
  const hubs: GitHub[] = [];

  afterEach(() => {
    boxes.splice(0).forEach((box) => box.discard());
    hubs.splice(0).forEach((hub) => hub.discard());
    vi.restoreAllMocks();
  });

  async function world() {
    const hub = gitGithub();
    hubs.push(hub);
    const base = hub.push({ 'index.html': 'old\n' });
    const box = realBox();
    boxes.push(box);
    box.write('index.html', 'old\n');
    box.markBaseline();
    const store = memorySaved();
    const copies = memoryCopies();
    const gh = { ...hub, visibility: async () => Visibility.Public };
    const tick = (nowMs: number, over: Partial<TickContext> = {}): TickContext => ({ run: box.run, gh, store, copies, busy: new Set(), nowMs, urgency: Urgency.Now, project: { id: PROJECT, orgId: ORG, repo: 'acme/site', baseSha: base, name: 'site' }, ...over });
    const row = { id: 'r1', orgId: ORG, projectId: PROJECT, repo: 'acme/site', providerName: 'box-1', state: SandboxState.Running, baseSha: base, deadlineAtMs: T0 } as SandboxRow;
    const deps = (nowMs: number): BackstopDeps => ({ provider: { run: async (_name: string, command: { args: string[] }) => ({ exitCode: 0, stderr: '', stdout: await box.run(command.args[1]) }) } as never, saved: store, copies, github: async () => gh, nowMs: () => nowMs });

    box.write('board.json', 'one\n');
    await autosaveTick(tick(T0));

    return { box, store, copies, tick, row, deps };
  }

  const namedAndStored = async ({ store, copies }: Awaited<ReturnType<typeof world>>) => copies.held.has((await store.get(PROJECT))!.copy!.path);

  it('the row always names a copy that is stored, when a second one fails because the machine is stopping', async () => {
    const made = await world();
    made.box.write('board.json', 'two\n');
    const dying = async (script: string) => (script.includes('write-tree') ? 'another-tree' : Promise.reject(new Error('the machine is stopping')));

    let go = (): void => undefined;
    const held = new Promise<void>((resolve) => (go = resolve));
    const slow = async (script: string) => (script.includes('write-tree') && (await held), made.box.run(script));

    const first = autosaveTick(made.tick(T0 + TICK_MS, { run: slow }));
    const second = await autosaveTick(made.tick(T0 + TICK_MS + 10, { run: dying }));
    go();

    expect([await first, second]).toEqual([Verdict.Save, Verdict.Busy]);
    expect(await namedAndStored(made)).toBe(true);
    expect(made.copies.held.size).toBe(1);
  });

  it('a stop waits for the save that is running, then keeps what came after it', async () => {
    const made = await world();
    made.box.write('board.json', 'two\n');
    const running = autosaveTick(made.tick(T0 + TICK_MS));
    made.box.write('last.json', 'three\n');

    expect(await saveOrCopy(made.deps(T0 + 2 * TICK_MS), made.row)).toEqual({ stop: true, how: Backstop.Copied });
    await running;

    expect(await namedAndStored(made)).toBe(true);
    expect((await made.store.get(PROJECT))!.claim ?? null).toBeNull();
  });

  it('a machine that gives no file tree is a wait and changes nothing', async () => {
    const made = await world();
    const before = (await made.store.get(PROJECT))!.copy;

    expect(await autosaveTick(made.tick(T0 + TICK_MS, { run: async () => '' }))).toBe(Verdict.Wait);
    expect((await made.store.get(PROJECT))!.copy).toEqual(before);
  });

  it('an upload that did not arrive is a failed save, and the old copy stays', async () => {
    const made = await world();
    const before = (await made.store.get(PROJECT))!.copy!;
    made.box.write('board.json', 'two\n');

    await autosaveTick(made.tick(T0 + TICK_MS, { copies: { ...made.copies, put: async () => undefined } }));

    const after = (await made.store.get(PROJECT))!;
    expect(after.copy).toEqual(before);
    expect(after.autosave.failures).toBe(1);
    expect(await namedAndStored(made)).toBe(true);
  });

  it('a named copy that is gone gives way to the newest one stored, and says so', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const copies = memoryCopies();
    const at = (name: string) => `${ORG}/${PROJECT}/${name}`;
    await Promise.all(['100.json.gz', '300.json.gz', '200.json.gz', 'carry-ada-mac.json.gz', '900.tgz'].map((name) => copies.put(at(name), new Uint8Array([1]))));
    const saved = { ...seed(), copy: { path: at('250.json.gz'), expiresAtMs: NOW }, aside: { path: at('900.tgz'), atMs: NOW } };

    expect(await storedCopyOf(copies, { orgId: ORG, projectId: PROJECT }, saved)).toBe(at('300.json.gz'));
    expect(said.mock.calls[0][0]).toContain('saved_copy_missing');
    expect(await storedCopyOf(memoryCopies(), { orgId: ORG, projectId: PROJECT }, saved)).toBeNull();
  });
});
