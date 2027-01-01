import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_GAP_MS, QUIET_MS, TICK_MS, Urgency, Verdict, autosaveTick, emptySaved, freshAutosave, memorySaved, type SavedWork, type TickContext } from './autosave';
import { APP_DIR, RESTORED_FILE, bootstrapScript, fetchLine, restoreScript } from './bootstrap';
import { cleanSaved, type Cleaning } from './clean-saved';
import { cleaningOf } from './clean-live';
import { MAX_FILE_BYTES } from './collect';
import { COPY_TTL_MS, memoryCopies } from './copy';
import { EMPTY_TREE, OWN_OWNER, isOwnRepo, ownFilesPort, ownProjectsOn, ownRepoOf } from './own-files';
import { sandboxStore } from './ledger-db';
import { UNUSED_DELETE_MS, UNUSED_NOTICE_MS } from './limits';
import { Retired, retire } from './retire';
import { saveRow, Pull } from './save-row';
import { SaveOutcome } from './save-out';
import { Outcome, Refusal, openSandbox, statusOf, type Deps } from './service';
import { startPointOf } from './start-point';
import { SandboxState } from './states';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { fakeProvider } from './testing/fake-provider';
import { Fetched, realBox, type RealBox } from './testing/real-box';
import { WipPlace } from './visibility';
import { HeldReason } from '../../../../packages/carry-on/src/secrets';
import { Access } from './write-access';
import { checkWrite } from './write-check';
import { autosaveMachine } from './autosave-all';
import { saveOrCopy } from './backstop';

const NOW = Date.UTC(2026, 11, 31, 12, 0, 0);
const DAY = 86_400_000;
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const OWN_REPO = ownRepoOf(PROJECT);
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };
const ACCOUNT = { emailConfirmed: true, createdAtMs: NOW - 30 * DAY };
const ALLOWANCE = { concurrentPerUser: 2, concurrentPerOrg: 5, dailyHoursPerUser: 10, skipsAccountAge: true, onCloudPlan: true };
const MACHINE_ROOT = '/vercel';

const boxes: RealBox[] = [];
const dirs: string[] = [];

afterEach(() => {
  boxes.splice(0).forEach((box) => box.discard());
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const boxOf = (fetched = Fetched.Whole): RealBox => {
  const box = realBox(fetched);
  boxes.push(box);

  return box;
};

function makeDeps(env: Record<string, string | undefined> = READY_ENV) {
  const provider = fakeProvider(NOW);
  const db = fakeDb({}, { unique: { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] } });
  const store = sandboxStore(db);
  const saved = memorySaved();
  const copies = memoryCopies(() => NOW);
  const deps: Deps = {
    provider,
    store,
    saved,
    copies,
    env,
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: {
      hosting: async () => null,
      visitors: async () => 0,
      session: async () => null,
      start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 3_600_000, ended: false }),
      touch: async () => undefined,
      close: async () => undefined,
      hostToken: async () => 'host'
    }
  };

  return { provider, store, saved, copies, deps };
}

function listArchive(tgz: Uint8Array): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'feega-own-tar-'));
  dirs.push(dir);
  const file = join(dir, 'copy.tgz');
  writeFileSync(file, tgz);
  const out = execFileSync('tar', ['tzf', file], { encoding: 'utf8' });

  return out.split('\n').map((line) => line.replace(/^\.\//, '')).filter(Boolean).sort();
}

describe('own-files helpers', () => {
  it('names own repos under OWN_OWNER and detects them', () => {
    expect(OWN_OWNER).toBe('feega.local');
    expect(ownRepoOf(PROJECT)).toBe(`${OWN_OWNER}/${PROJECT}`);
    expect(isOwnRepo(OWN_REPO)).toBe(true);
    expect(isOwnRepo('acme/shop')).toBe(false);
    expect(isOwnRepo(null)).toBe(false);
  });

  it('reads the CLOUD_OWN_PROJECTS switch', () => {
    expect(ownProjectsOn({ CLOUD_OWN_PROJECTS: '1' })).toBe(true);
    expect(ownProjectsOn({ CLOUD_OWN_PROJECTS: '0' })).toBe(false);
    expect(ownProjectsOn({})).toBe(false);
  });
});

describe('bootstrap script for own projects and repo projects', () => {
  it('starts an own project as an empty git repo with no remote and nothing fetched', () => {
    const script = bootstrapScript({ repo: OWN_REPO, sha: EMPTY_TREE, hostPackage: 'feega@0.5.9' });

    expect(script).toContain('git init -q');
    expect(script).not.toContain('git remote add origin');
    expect(script).not.toContain('api.github.com');
    expect(script).not.toContain('/vercel/repo.tgz');
    expect(script).not.toContain('step tarball');
    expect(() => fetchLine(OWN_REPO, EMPTY_TREE, null)).toThrow();
    expect(() => bootstrapScript({ repo: `${OWN_OWNER}/../bad`, sha: EMPTY_TREE, hostPackage: 'feega@0.5.9' })).toThrow();
  });

  it('produces the exact same bootstrap script for a project with a repository', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123def456', hostPackage: 'feega@0.5.9' });

    expect(script).toContain('step tarball');
    expect(script).toContain('curl -fsSL -o /vercel/repo.tgz https://api.github.com/repos/acme/shop/tarball/abc123def456');
    expect(script).toContain('tar xzf /vercel/repo.tgz --strip-components=1');
    expect(script).toContain('rm -f /vercel/repo.tgz');
    expect(script).toContain('git remote add origin https://github.com/acme/shop.git');
  });

  it('issues no GitHub token, ticket or archive when opening an own project', async () => {
    const { provider, deps } = makeDeps();
    const issue = vi.fn(async () => 'ticket-12345678901234567890');
    deps.archive = { url: 'https://oh.feega.app/api/v1/cloud/sandbox/tarball', issue };

    const opened = await openSandbox(deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'sketch', repo: OWN_REPO }, sha: EMPTY_TREE, githubToken: 'ghs_should_not_be_used', account: ACCOUNT, allowance: ALLOWANCE });

    expect(opened.outcome).toBe(Outcome.Started);
    expect(issue).not.toHaveBeenCalled();
    expect(JSON.stringify(provider.calls.find((call) => call.op === 'create')?.args)).not.toContain('ghs_should_not_be_used');
    const script = JSON.stringify(provider.calls.find((call) => call.op === 'run')?.args);
    expect(script).toContain('git init -q');
    expect(script).not.toContain('api.github.com');
  });
});

describe('autosave for own projects', () => {
  it('always writes a private whole-tree copy including large files, keeps secrets out, and removes the old copy only after storing the new one', async () => {
    const box = boxOf(Fetched.Whole);
    const saved = memorySaved();
    const copies = memoryCopies(() => NOW);
    const gh = ownFilesPort();
    const blobSpy = vi.spyOn(gh, 'blob');
    const moveRefSpy = vi.spyOn(gh, 'moveRef');

    box.write('index.html', '<h1>hi</h1>\n');
    box.write('video.bin', 'x'.repeat(MAX_FILE_BYTES + 10));
    box.write('.env', 'SECRET=1\n');
    box.markBaseline();

    const tick = (nowMs: number): TickContext => ({
      run: box.run,
      gh,
      store: saved,
      copies,
      busy: new Set(),
      nowMs,
      urgency: Urgency.Now,
      wip: () => WipPlace.GithubRef,
      project: { id: PROJECT, orgId: ORG, repo: OWN_REPO, baseSha: EMPTY_TREE, name: 'sketch' }
    });

    await autosaveTick(tick(NOW));
    const first = (await saved.get(PROJECT))!;
    expect(first.copy).toBeTruthy();
    expect(first.lastSha).toBeNull();
    expect(first.wip).toBe(WipPlace.PrivateCopy);
    expect(blobSpy).not.toHaveBeenCalled();
    expect(moveRefSpy).not.toHaveBeenCalled();

    const firstEntries = listArchive(copies.held.get(first.copy!.path)!);
    expect(firstEntries).toContain('index.html');
    expect(firstEntries).toContain('video.bin');
    expect(firstEntries).not.toContain('.env');

    box.write('second.txt', 'two\n');
    await autosaveTick(tick(NOW + TICK_MS + QUIET_MS));
    const second = (await saved.get(PROJECT))!;
    expect(second.copy!.path).not.toBe(first.copy!.path);
    expect(copies.held.has(first.copy!.path)).toBe(false);
    expect(copies.held.has(second.copy!.path)).toBe(true);
    expect(listArchive(copies.held.get(second.copy!.path)!)).toContain('second.txt');
  });

  const ownTick = (box: RealBox, saved: ReturnType<typeof memorySaved>, copies: ReturnType<typeof memoryCopies>, nowMs = NOW): TickContext => ({
    run: box.run,
    gh: ownFilesPort(),
    store: saved,
    copies,
    busy: new Set(),
    nowMs,
    urgency: Urgency.Now,
    project: { id: PROJECT, orgId: ORG, repo: OWN_REPO, baseSha: EMPTY_TREE, name: 'sketch' }
  });

  it('names every file it leaves out, ignored ones too, and keeps examples', async () => {
    const box = boxOf(Fetched.Whole);
    const [saved, copies] = [memorySaved(), memoryCopies(() => NOW)];
    box.write('index.html', '<h1>hi</h1>\n');
    box.write('.gitignore', '.env\n');
    box.write('.env', 'SECRET=1\n');
    box.write('server.pem', 'x\n');
    box.write('.env.example', 'SECRET=\n');
    box.write('src/pay.ts', `export const key = '${'sk_live_'}${'a1B2'.repeat(8)}';\n`);

    await autosaveTick(ownTick(box, saved, copies));

    const work = (await saved.get(PROJECT))!;
    expect(work.held.map((file) => file.path).sort()).toEqual(['.env', 'server.pem', 'src/pay.ts']);
    expect(listArchive(copies.held.get(work.copy!.path)!)).toContain('.env.example');
  });

  it('says so when the files cannot be listed, and keeps the copy it had', async () => {
    const box = boxOf(Fetched.Whole);
    const [saved, copies] = [memorySaved(), memoryCopies(() => NOW)];
    box.write('index.html', '<h1>hi</h1>\n');
    await autosaveTick(ownTick(box, saved, copies));
    const before = (await saved.get(PROJECT))!.copy!.path;

    box.write('later.txt', 'later\n');
    box.write('inner/b.txt', 'b\n');
    await box.run(`git init -q ${APP_DIR}/inner`);
    await autosaveTick(ownTick(box, saved, copies, NOW + MAX_GAP_MS));

    const after = (await saved.get(PROJECT))!;
    expect(after.lastError).toBeTruthy();
    expect(after.copy!.path).toBe(before);
    expect(copies.held.has(before)).toBe(true);
  });

  it('treats an empty folder as not an error', async () => {
    const box = boxOf(Fetched.Whole);
    const saved = memorySaved();
    const copies = memoryCopies(() => NOW);
    const verdict = await autosaveTick({
      run: box.run,
      gh: ownFilesPort(),
      store: saved,
      copies,
      busy: new Set(),
      nowMs: NOW,
      urgency: Urgency.Now,
      project: { id: PROJECT, orgId: ORG, repo: OWN_REPO, baseSha: EMPTY_TREE, name: 'empty' }
    });

    expect(verdict).toBe(Verdict.Idle);
    expect((await saved.get(PROJECT))?.lastError ?? null).toBeNull();
  });

  it('saves via autosaveMachine without calling deps.github', async () => {
    const box = boxOf(Fetched.Whole);
    box.write('a.txt', 'hello\n');
    const saved = memorySaved();
    const copies = memoryCopies(() => NOW);
    const github = vi.fn(async () => null);
    const provider = { run: async (_name: string, command: { args: string[] }) => ({ exitCode: 0, stderr: '', stdout: await box.run(command.args[1]) }) } as never;
    const row = { id: 'r1', orgId: ORG, projectId: PROJECT, repo: OWN_REPO, providerName: 'box-1', state: SandboxState.Running, baseSha: EMPTY_TREE, deadlineAtMs: NOW } as never;

    await autosaveMachine({ provider, saved, copies, github, nowMs: () => NOW }, row, Urgency.Now);

    expect(github).not.toHaveBeenCalled();
    expect((await saved.get(PROJECT))?.copy).toBeTruthy();
  });
});

describe('reopening an own project from its copy', () => {
  it('restores all files from the copy without fetching an old base', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-own-restore-'));
    dirs.push(root);
    const app = join(root, APP_DIR.slice(MACHINE_ROOT.length + 1));
    mkdirSync(app, { recursive: true });
    const src = join(root, 'src');
    for (const [path, content] of Object.entries({ 'index.html': '<h1>hello</h1>', 'nested/app.ts': 'export const ok = true;\n' })) {
      mkdirSync(dirname(join(src, path)), { recursive: true });
      writeFileSync(join(src, path), content);
    }
    const archive = join(root, 'copy.tgz');
    execFileSync('tar', ['czf', archive, '-C', src, '.']);

    const script = restoreScript(`file://${archive}`, null);
    execFileSync('bash', ['-c', script.replaceAll(MACHINE_ROOT, root)], { encoding: 'utf8' });

    expect(readFileSync(join(app, 'index.html'), 'utf8')).toBe('<h1>hello</h1>');
    expect(readFileSync(join(app, 'nested/app.ts'), 'utf8')).toBe('export const ok = true;\n');
    expect(existsSync(join(root, RESTORED_FILE.slice(MACHINE_ROOT.length + 1)))).toBe(true);
  });

  it('refuses to open with not_ready and creates no machine when the named copy is missing', async () => {
    const { provider, saved, deps } = makeDeps();
    await saved.put(PROJECT, { ...emptySaved(ORG, EMPTY_TREE, NOW - 1000), copy: { path: `${ORG}/${PROJECT}/1.tgz`, expiresAtMs: NOW + COPY_TTL_MS } });

    const opened = await openSandbox(deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'sketch', repo: OWN_REPO }, sha: EMPTY_TREE, githubToken: null, account: ACCOUNT, allowance: ALLOWANCE });

    expect(opened).toEqual({ outcome: Outcome.Refused, why: Refusal.NotReady });
    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(0);
  });

  it('refuses to open empty when a copy is stored that the saved work does not name', async () => {
    const { provider, copies, deps } = makeDeps();
    await copies.put(`${ORG}/${PROJECT}/1.tgz`, new Uint8Array([1, 2, 3]));

    const opened = await openSandbox(deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'sketch', repo: OWN_REPO }, sha: EMPTY_TREE, githubToken: null, account: ACCOUNT, allowance: ALLOWANCE });

    expect(opened).toEqual({ outcome: Outcome.Refused, why: Refusal.NotReady });
    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(0);
  });

  it('refuses to open with not_ready when the copy link cannot be read', async () => {
    const { provider, saved, copies, deps } = makeDeps();
    const path = `${ORG}/${PROJECT}/1.tgz`;
    await copies.put(path, new Uint8Array([1, 2, 3]));
    copies.link = async () => {
      throw new Error('storage down');
    };
    await saved.put(PROJECT, { ...emptySaved(ORG, EMPTY_TREE, NOW - 1000), copy: { path, expiresAtMs: NOW + COPY_TTL_MS } });

    const opened = await openSandbox(deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'sketch', repo: OWN_REPO }, sha: EMPTY_TREE, githubToken: null, account: ACCOUNT, allowance: ALLOWANCE });

    expect(opened).toEqual({ outcome: Outcome.Refused, why: Refusal.NotReady });
    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(0);
  });
});

describe('cleanSaved and clean-live for own projects', () => {
  it('never deletes the copy and never sends expiry mail regardless of age or warnings', async () => {
    const copies = memoryCopies();
    const path = `${ORG}/${PROJECT}/1.tgz`;
    await copies.put(path, new Uint8Array([1]));
    const old: SavedWork = {
      ...emptySaved(ORG, EMPTY_TREE, NOW - 120 * DAY),
      copy: { path, expiresAtMs: NOW - 100 * DAY + COPY_TTL_MS, downloadedAtMs: NOW - 90 * DAY, mailedAtMs: NOW - 80 * DAY, warnedAtMs: NOW - 50 * DAY }
    };
    const stored = new Map([[PROJECT, old]]);
    const isMerged = vi.fn(async () => true);
    const removeRef = vi.fn(async () => undefined);
    const notifyKept = vi.fn(async () => undefined);
    const cleaning: Cleaning = {
      all: async () => [{ projectId: PROJECT, repo: OWN_REPO, saved: stored.get(PROJECT)! }],
      put: async (id, value) => void stored.set(id, value),
      copies,
      isMerged,
      removeRef,
      notifyKept,
      nowMs: () => NOW
    };

    await cleanSaved(cleaning);

    expect(copies.held.has(path)).toBe(true);
    expect(stored.get(PROJECT)?.copy?.path).toBe(path);
    expect(isMerged).not.toHaveBeenCalled();
    expect(removeRef).not.toHaveBeenCalled();
    expect(notifyKept).not.toHaveBeenCalled();
  });

  it('never calls GitHub from cleaningOf for own repos', async () => {
    const github = vi.fn(async () => {
      throw new Error('should not be called');
    });
    const cleaning = cleaningOf({ saved: memorySaved(), copies: memoryCopies(), github, mailer: { origin: 'https://oh.feega.app', emailOf: async () => null, send: async () => undefined }, creatorOf: async () => null, nowMs: () => NOW });

    expect(await cleaning.isMerged(ORG, OWN_REPO, EMPTY_TREE)).toBe(false);
    await cleaning.removeRef(ORG, OWN_REPO, 'refs/feega/autosave/x');
    expect(github).not.toHaveBeenCalled();
  });
});

describe('retire for own projects', () => {
  async function idleOwn(copyMadeAtMs: number | null, storeBytes: boolean, held: SavedWork['held'] = []) {
    const { provider, store, saved, copies, deps } = makeDeps({ ...READY_ENV, SANDBOX_IDLE_DELETE: '2026-01-01' });
    const lastLifeMs = NOW - UNUSED_DELETE_MS - 10 * DAY;
    const row = await store.insert({ orgId: ORG, projectId: PROJECT, provider: 'vercel' as never, providerName: 'box-1', region: 'fra1', repo: OWN_REPO, shareSessionId: null, hostVersion: 'feega@0.5.9', createdBy: 'ada', baseSha: EMPTY_TREE }, lastLifeMs);
    if (!row) {
      throw new Error('row not made');
    }

    await store.move(row.id, [SandboxState.Creating], SandboxState.Stopped, { startedAtMs: lastLifeMs });
    const fresh = (await store.byProject(PROJECT))!;
    const path = `${ORG}/${PROJECT}/copy.tgz`;
    if (storeBytes) {
      await copies.put(path, new Uint8Array([1, 2, 3]));
    }
    await saved.put(PROJECT, {
      ...emptySaved(ORG, EMPTY_TREE, lastLifeMs),
      noticedAtMs: NOW - UNUSED_NOTICE_MS - DAY,
      held,
      copy: copyMadeAtMs === null ? null : { path, expiresAtMs: copyMadeAtMs + COPY_TTL_MS }
    });
    deps.alert = async () => undefined;

    return { provider, deps, row: fresh };
  }

  it('keeps an own project when there is no copy', async () => {
    const { provider, deps, row } = await idleOwn(null, false);

    expect(await retire(deps, row)).toBe(Retired.Kept);
    expect(provider.calls.filter((call) => call.op === 'remove')).toHaveLength(0);
  });

  it('keeps an own project when the copy is older than the last change', async () => {
    const { provider, deps, row } = await idleOwn(NOW - UNUSED_DELETE_MS - 20 * DAY, true);

    expect(await retire(deps, row)).toBe(Retired.Kept);
    expect(provider.calls.filter((call) => call.op === 'remove')).toHaveLength(0);
  });

  it('keeps an own project when the copy is missing from storage', async () => {
    const { provider, deps, row } = await idleOwn(NOW - DAY, false);

    expect(await retire(deps, row)).toBe(Retired.Kept);
    expect(provider.calls.filter((call) => call.op === 'remove')).toHaveLength(0);
  });

  it('keeps an own project while a file lives only on its machine', async () => {
    const { provider, deps, row } = await idleOwn(NOW - UNUSED_DELETE_MS - 5 * DAY, true, [{ path: 'src/pay.ts', reason: HeldReason.Content }]);

    expect(await retire(deps, row)).toBe(Retired.Kept);
    expect(provider.calls.filter((call) => call.op === 'remove')).toHaveLength(0);
  });

  it('deletes an own project when a stored copy exists and is not older than the last change', async () => {
    const { provider, deps, row } = await idleOwn(NOW - UNUSED_DELETE_MS - 5 * DAY, true);

    expect(await retire(deps, row)).toBe(Retired.Deleted);
    expect(provider.calls.filter((call) => call.op === 'remove')).toHaveLength(1);
  });
});

describe('no GitHub calls or links for own projects', () => {
  it('shows no link, no owner and no installUrl in statusOf', async () => {
    const { provider, saved, deps } = makeDeps();
    const installUrl = vi.fn(async () => 'https://github.com/settings/installations/1');
    deps.installUrl = installUrl;
    await openSandbox(deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'sketch', repo: OWN_REPO }, sha: EMPTY_TREE, githubToken: null, account: ACCOUNT, allowance: ALLOWANCE });
    const name = provider.calls.find((call) => call.op === 'create')!.name;
    provider.setStage(name, 'ready');
    await saved.put(PROJECT, { ...emptySaved(ORG, EMPTY_TREE, NOW), autosave: freshAutosave('tree', NOW), lastError: 'no-write', visible: { branch: 'feega/x', sha: 'abc', pullUrl: 'https://github.com/x/y/pull/1' } });

    const status = await statusOf(deps, { projectId: PROJECT });

    expect(status.saved).toMatchObject({ linkUrl: null, pullUrl: null, allowUrl: null, owner: '', privateOnly: true });
    expect(installUrl).not.toHaveBeenCalled();
  });

  it('skips checkWrite, saveRow, startPointOf and backstop GitHub calls', async () => {
    const saved = memorySaved();
    const port = { installations: vi.fn(async () => []), repos: vi.fn(async () => []) };
    expect(await checkWrite({ port, repo: OWN_REPO, store: saved, project: { id: PROJECT, orgId: ORG }, baseSha: EMPTY_TREE, nowMs: NOW })).toBe(Access.Unknown);
    expect(port.installations).not.toHaveBeenCalled();

    const github = vi.fn(async () => {
      throw new Error('should not be called');
    });
    const row = { id: 'r1', orgId: ORG, projectId: PROJECT, repo: OWN_REPO, providerName: 'box-1', state: SandboxState.Running, baseSha: EMPTY_TREE, deadlineAtMs: NOW } as never;
    const savedOut = await saveRow({ provider: fakeProvider(NOW), saved, github, nowMs: () => NOW }, row, Pull.Open);
    expect(savedOut.outcome).toBe(SaveOutcome.NoWrite);
    expect(github).not.toHaveBeenCalled();

    const gh = ownFilesPort();
    const entriesSpy = vi.spyOn(gh, 'baseEntries');
    expect(await startPointOf({ gh, store: saved, project: { id: PROJECT, orgId: ORG, repo: OWN_REPO, name: 'sketch' }, saved: null, headSha: EMPTY_TREE, person: 'ada', nowMs: NOW })).toEqual({ sha: EMPTY_TREE, resumeSha: null, clashes: [] });
    expect(entriesSpy).not.toHaveBeenCalled();

    const box = boxOf(Fetched.Whole);
    box.write('note.txt', 'saved on stop\n');
    const copies = memoryCopies(() => NOW);
    const provider = { run: async (_name: string, command: { args: string[] }) => ({ exitCode: 0, stderr: '', stdout: await box.run(command.args[1]) }) } as never;
    const stopResult = await saveOrCopy({ provider, saved, copies, github, nowMs: () => NOW }, row);
    expect(stopResult).toEqual({ stop: true, how: 'copied' });
    expect(github).not.toHaveBeenCalled();
  });
});
