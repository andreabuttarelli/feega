import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { autosaveRefOf, memorySaved } from './autosave';
import { dropPrivate, CHATS_FILE, PRIVATE_FILE, PRIVATE_LIST, unpackPrivate, REOPEN_FILES_PREFIX, REOPEN_HOST_PREFIX, ReopenHost } from './bootstrap';
import { memoryCopies, type Delta } from './copy';
import { sandboxStore } from './ledger-db';
import { ProviderKind, RunState } from './provider';
import { reap } from './reaper';
import { nameOf, openSandbox, Outcome, statusOf, type Deps } from './service';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { gitGithub, type GitHub } from './testing/git-github';
import { realBox, type RealBox } from './testing/real-box';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';
import { Visibility } from './visibility';

const NOW = Date.UTC(2026, 11, 28, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const REPO = 'acme/shop';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const FILES = { 'index.html': 'old\n', 'src/app.ts': 'one\n', '.gitignore': '.env.secret\n' };
const CHATS_KEY = 'feegaInspect.aiChats';
const ROOT_HASH = createHash('sha256').update('/vercel/app').digest('hex').slice(0, 16);
const HOUR = 3_600_000;
const chat = { id: 'c1', agent: 'claude', title: 'About the hero', createdAt: 1, updatedAt: 1, sessionId: 's-old', mode: null, modes: [], configs: [], chosen: {}, items: [] };

const hubs: GitHub[] = [];
const boxes: RealBox[] = [];

afterEach(() => {
  boxes.splice(0).forEach((box) => box.discard());
  hubs.splice(0).forEach((hub) => hub.discard());
});

const stateOf = (box: RealBox) => join(dirname(box.app), '.cache', 'feega', ROOT_HASH, 'state.json');
const chatsOf = (box: RealBox): string[] => (existsSync(stateOf(box)) ? (JSON.parse(readFileSync(stateOf(box), 'utf8'))[CHATS_KEY] ?? []).map((one: { title: string }) => one.title) : []);
const read = (box: RealBox, path: string) => readFileSync(join(box.app, path), 'utf8');

const writeChat = (box: RealBox) => {
  mkdirSync(dirname(stateOf(box)), { recursive: true });
  writeFileSync(stateOf(box), JSON.stringify({ [CHATS_KEY]: [chat], 'feegaInspect.pids': [1] }));
};

function world(visibility = Visibility.Private) {
  const hub = gitGithub();
  hubs.push(hub);
  let head = hub.push(FILES);
  const gh = { ...hub, visibility: async () => visibility };
  const provider = fakeProvider(NOW);
  const disks = new Map<string, RealBox>();
  const unreadable = new Set<string>();
  const clock = { nowMs: NOW };
  const oldImage = { missesHost: false };
  const fake = { run: provider.run, create: provider.create, write: provider.write, start: provider.start };
  const diskOf = (name: string): RealBox => disks.get(name) as RealBox;

  provider.create = async (spec) => {
    const made = await fake.create(spec);
    const disk = realBox();
    boxes.push(disk);
    disks.set(spec.name, disk);

    return made;
  };
  provider.start = async (name) => {
    if (unreadable.has(name)) {
      throw new Error('cannot start');
    }

    return fake.start(name);
  };
  provider.write = async (name, path, content) => {
    await fake.write(name, path, content);
    writeFileSync(join(dirname(diskOf(name).app), path.replace('/vercel/', '')), content);
  };
  provider.run = async (name, command) => {
    const faked = await fake.run(name, command);
    const script = command.args?.at(-1) ?? '';
    if (oldImage.missesHost && script.includes('feega-host-new.tgz ] || exit')) {
      return { exitCode: 0, stdout: `${REOPEN_FILES_PREFIX}ok\n${REOPEN_HOST_PREFIX}${ReopenHost.Missing}\n`, stderr: '' };
    }
    const onDisk = !command.detached && [PRIVATE_LIST, PRIVATE_FILE, CHATS_FILE, 'write-tree', 'ls-files', 'cat-file', 'feega-machine-made', 'rev-parse', 'update-delta'].some((part) => script.includes(part));

    return onDisk ? { exitCode: 0, stdout: await diskOf(name).run(script), stderr: '' } : faked;
  };

  const saved = memorySaved();
  const copies = memoryCopies(() => clock.nowMs);
  const deps: Deps = {
    provider,
    kind: ProviderKind.Agent37,
    store: sandboxStore(fakeDb({}, { unique: UNIQUE })),
    env: { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj', AGENT37_API_KEY: 'k', SANDBOX_PROVIDER: 'agent37', SANDBOX_HOST_PACKAGE: '/vercel/feega-host-new.tgz' },
    saved,
    copies,
    github: async () => gh,
    nowMs: () => clock.nowMs,
    host: { spec: '/vercel/feega-host-new.tgz' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: {
      hosting: async () => null,
      visitors: async () => 0,
      session: async () => null,
      start: async () => ({ sid: 'sid', url: 'https://sid.feega.cloud', expiresAtMs: NOW + 12 * HOUR, ended: false }),
      touch: async () => undefined,
      close: async () => undefined,
      hostToken: async () => 'host'
    }
  };

  const input = () => ({ userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: REPO }, sha: head, githubToken: 'ghs_1', account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });
  const row = async () => (await deps.store.byProject(PROJECT))!;
  const pass = (ms: number) => {
    clock.nowMs += ms;
    provider.clock.nowMs = clock.nowMs;
  };

  const boot = async (name: string) => {
    const sha = (await saved.get(PROJECT))?.lastSha ?? ((await row()).baseSha as string);
    const disk = diskOf(name);
    for (const path of Object.keys(FILES)) {
      disk.write(path, hub.show(sha, path)!.toString());
    }
    await disk.run(unpackPrivate());
    await disk.run(dropPrivate());
    disk.markBaseline();
  };

  const ready = async () => {
    provider.setStage((await row()).providerName, 'ready');
    await statusOf(deps, { projectId: PROJECT });
  };

  const open = async () => {
    const opened = await openSandbox(deps, input());
    const name = (await row()).providerName;
    await boot(name);
    await ready();

    return { opened, name, disk: diskOf(name) };
  };

  const stop = async () => {
    const now = await row();
    await deps.store.move(now.id, [now.state], SandboxState.Stopped, { stoppedAtMs: clock.nowMs });
    provider.kill(now.providerName);
  };

  const rebuild = async () => {
    await stop();
    oldImage.missesHost = true;
    provider.boxes.get((await row()).providerName)!.files.clear();
    pass(2 * HOUR);

    return open();
  };

  const autosaved = async (disk: RealBox) => {
    const tree = (await disk.run('cd /vercel/app && git add -A -- . && git write-tree')).trim();
    await saved.put(PROJECT, { orgId: ORG, baseSha: head, autosave: { seenTree: tree, savedTree: tree, changedAtMs: NOW, savedAtMs: NOW, dirtySinceMs: null, failures: 0, retryAtMs: 0 }, ref: autosaveRefOf({ id: PROJECT, name: 'shop' }), lastSha: null, held: [], lastError: null });
  };

  const upstream = (files: Record<string, string>) => {
    head = hub.push(files);
  };

  return { deps, provider, saved, copies, boot, hub, unreadable, open, rebuild, stop, row, pass, input, autosaved, upstream, old: nameOf(ORG, PROJECT), has: (name: string) => provider.boxes.has(name) };
}

describe('a rebuild takes the work from the old disk', () => {
  it('keeps an edit autosave never saw', async () => {
    const w = world();
    const { disk } = await w.open();
    await w.autosaved(disk);
    disk.write('src/app.ts', 'unsaved\n');

    const fresh = await w.rebuild();

    expect(read(fresh.disk, 'src/app.ts')).toBe('unsaved\n');
    expect(w.has(w.old)).toBe(false);
  });

  it('puts an unsaved edit of a public repository in the private copy', async () => {
    const w = world(Visibility.Public);
    const { disk } = await w.open();
    disk.write('src/app.ts', 'unsaved\n');

    await w.rebuild();

    const copy = (await w.saved.get(PROJECT))!.copy!.path;
    const delta = JSON.parse(gunzipSync(await w.copies.read(copy)).toString()) as Delta;
    expect(delta.files.map((file) => [file.path, Buffer.from(file.base64, 'base64').toString()])).toContainEqual(['src/app.ts', 'unsaved\n']);
    expect(w.has(w.old)).toBe(false);
  });

  it('keeps the old machine when its disk cannot be read, and opens anyway', async () => {
    const w = world();
    const { disk } = await w.open();
    disk.write('src/app.ts', 'unsaved\n');
    w.unreadable.add(w.old);

    const { opened } = await w.rebuild();

    expect(opened.outcome).toBe(Outcome.Started);
    expect(w.has(w.old)).toBe(true);
  });

  it('does not delete a kept disk at the next rebuild either', async () => {
    const w = world();
    await w.open();
    w.unreadable.add(w.old);
    await w.rebuild();

    const second = await w.rebuild();

    expect(second.name).not.toBe(w.old);
    expect(w.has(w.old)).toBe(true);
  });

  it('removes the old machine of an untouched project', async () => {
    const w = world();
    await w.open();

    await w.rebuild();

    expect(w.has(w.old)).toBe(false);
  });

  it('keeps both sides when a newer commit changed the same file', async () => {
    const w = world();
    const { disk } = await w.open();
    disk.write('src/app.ts', 'mine\n');
    w.upstream({ 'src/app.ts': 'theirs\n' });

    await w.rebuild();

    const stored = (await w.saved.get(PROJECT))!;
    expect(w.hub.show(stored.lastSha as string, 'src/app.ts')?.toString()).toBe('mine\n');
    expect(w.hub.show(stored.lastSha as string, stored.clashes![0].copy as string)?.toString()).toBe('theirs\n');
  });

  it('lists the chats on the new machine, and nothing else of the old state', async () => {
    const w = world();
    writeChat((await w.open()).disk);

    const { disk } = await w.rebuild();

    expect(chatsOf(disk)).toEqual(['About the hero']);
    expect(readFileSync(stateOf(disk), 'utf8')).not.toContain('pids');
    expect(w.has(w.old)).toBe(false);
  });

  it('carries .env over two rebuilds, ignored by git or not', async () => {
    const w = world();
    const first = await w.open();
    first.disk.write('.env', 'KEY=1\n');
    first.disk.write('.env.secret', 'S=1\n');
    await w.rebuild();

    const { disk } = await w.rebuild();

    expect(read(disk, '.env')).toBe('KEY=1\n');
    expect(read(disk, '.env.secret')).toBe('S=1\n');
  });
});

describe('edits made on the web while the machine sleeps', () => {
  const NOTE = '.feega/boards/plan/note.txt';

  const webEdit = async (w: ReturnType<typeof world>, text: string, before: string) => {
    const row = await w.row();
    const now = (await w.saved.get(PROJECT))!;
    const from = now.lastSha ?? (row.baseSha as string);
    const tree = await w.hub.tree(REPO, await w.hub.baseTree(REPO, from), [{ path: NOTE, mode: '100644', type: 'blob', sha: await w.hub.blob(REPO, Buffer.from(text).toString('base64')) }]);
    const lastSha = await w.hub.commit(REPO, { message: 'x', tree, parent: from });
    const was = await w.hub.blob(REPO, Buffer.from(before).toString('base64'));
    await w.saved.put(PROJECT, { ...now, lastSha, web: { [NOTE]: was }, autosave: { ...now.autosave, savedTree: null, seenTree: null } });
  };

  const slept = async (w: ReturnType<typeof world>) => {
    w.upstream({ [NOTE]: 'old' });
    const { disk } = await w.open();
    disk.write(NOTE, 'old');
    disk.markBaseline();
    await w.autosaved(disk);
    await w.stop();

    return disk;
  };

  it('arrive on the disk it kept', async () => {
    const w = world();
    const disk = await slept(w);
    await webEdit(w, 'from the web', 'old');
    w.pass(2 * HOUR);

    await openSandbox(w.deps, w.input());

    expect(read(disk, NOTE)).toBe('from the web');
    expect((await w.saved.get(PROJECT))!.web).toBeNull();
  });

  it('are not lost when the machine is rebuilt', async () => {
    const w = world();
    await slept(w);
    await webEdit(w, 'from the web', 'old');

    await w.rebuild();

    expect(w.hub.show((await w.saved.get(PROJECT))!.lastSha as string, NOTE)?.toString()).toBe('from the web');
  });

  it('stand beside what the disk never saved', async () => {
    const w = world();
    const disk = await slept(w);
    disk.write(NOTE, 'on the machine');
    await webEdit(w, 'from the web', 'old');
    w.pass(2 * HOUR);

    await openSandbox(w.deps, w.input());

    expect(read(disk, NOTE)).toBe('on the machine');
    expect(read(disk, '.feega/boards/plan/note.from-github.txt')).toBe('from the web');
  });
});

describe('no machine is deleted unproven', () => {
  const failedRebuild = async (w: ReturnType<typeof world>, before: (made: string) => unknown) => {
    await w.open();
    await w.stop();
    w.provider.boxes.get(w.old)!.state = RunState.Stopped;
    w.pass(2 * HOUR);
    w.deps.kind = ProviderKind.Agent37;
    const row = await w.row();
    await w.deps.store.move(row.id, [row.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: NOW });
    await openSandbox(w.deps, w.input());
    const made = (await w.row()).providerName;
    await before(made);
    w.provider.setStage(made, 'failed:start:feega: no dev script');
    await statusOf(w.deps, { projectId: PROJECT });

    return made;
  };

  it('a failed open keeps the new machine when its disk cannot be read', async () => {
    const w = world();

    const made = await failedRebuild(w, (name) => w.unreadable.add(name));

    expect((await w.row()).providerName).toBe(w.old);
    expect(w.has(made)).toBe(true);
  });

  it('a failed open removes a new machine that holds nothing but the repository', async () => {
    const w = world();

    const made = await failedRebuild(w, (name) => w.boot(name));

    expect(w.has(made)).toBe(false);
  });

  it('the reaper keeps an old machine whose disk was never read', async () => {
    const w = world();
    const { disk } = await w.open();
    disk.write('src/app.ts', 'unsaved\n');
    w.unreadable.add(w.old);
    const fresh = await w.rebuild();
    await w.autosaved(fresh.disk);
    w.pass(25 * HOUR);

    await reap(w.deps);

    expect(w.has(w.old)).toBe(true);
  });

  it('the reaper keeps a machine no row knows', async () => {
    const w = world();
    await w.open();
    await w.provider.create({ name: 'fs-nobody', tags: { app: 'feega-sandbox', org: ORG, project: 'gone' }, timeoutMs: 1000, networkPolicy: 'deny-all' });
    await w.provider.stop('fs-nobody');
    w.pass(72 * HOUR);

    await reap(w.deps);

    expect(w.has('fs-nobody')).toBe(true);
  });
});
