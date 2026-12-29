process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { LiveProp } from '@feega/live-edit/live-fields';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

import { fakeDb, type FakeDb } from '../../src/lib/server/cloud/testing/fake-db';
import { Admission, admit } from '../../src/lib/server/cloud/host-access';
import { attachTo, CLIENT_TOKEN_TTL_S } from '../../src/lib/server/cloud/host-attach';
import { issueHostToken, Link } from '../../src/lib/server/cloud/host-link';
import { checkOwner, Owner } from '../../src/lib/server/cloud/host-owner';
import { PROOF_HEADER } from '../../packages/share-protocol/src/host-proof';
import { hostFor, memberOf } from '../../src/lib/server/cloud/host-registry';
import { confirmPairing, Pairing, startPairing } from '../../src/lib/server/cloud/host-pairing';
import { mintOwnerGrant } from '../../src/lib/server/cloud/owner-grant';
import { hostFiles } from '../../npx/src/host/files';
import { AttachKind, Outcome } from '../../packages/share-protocol/src/attach';
import { Attacher } from '../../packages/host-client/src/attach';
import type { Wire } from '../../packages/host-client/src/client';
import { ConnectionKind, connect, type ConnectPorts } from '../../mobile/src/transport/connect';
import { Outbox } from '../../mobile/src/transport/outbox';
import { attachHost, relayLinkOf, webFetch, type Api } from '../../mobile/src/transport/relay';
import { openSocket } from '../../mobile/src/transport/socket-link';
import { BOOT_MS, LOOPBACK, SECRET, bootRelay, sleep, type Relay } from './rig';

const ORG = 'org-1';
const OWNER_SECRET = 'owner-only-e2e-secret';
const OWNER = 'ada';
const EDITOR = 'bob';
const VIEWER = 'vic';
const CLI = join(__dirname, '../../npx/dist/cli.cjs');
const FIXTURE = join(__dirname, '../../inspect/src/host/impact-fixtures/react');
const FAKE_AGENT = join(__dirname, '../../inspect/src/host/ai/fake-acp-agent.mjs');
const CARD = 'src/components/Card.tsx';
const CARD_AT = `${CARD}:4:10`;
const HOST_READY_MS = 90_000;
const LOG_LIMIT_BYTES = 12_000;
const CUT_SHORT_MS = 5000;
const CUT_LONG_MS = 60_000;
const BURST_APPLIED_MS = 60_000;
const RECONNECTIONS = 50;
const RESULTS = process.env.HOST_ATTACH_RESULTS;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const SEQ_KEY = '@seq';

type Proof = { what: string; ms: number | null; bytes: number | null; note: string };

const proofs: Proof[] = [];
const record = (what: string, ms: number | null, bytes: number | null, note = '') => proofs.push({ what, ms: ms === null ? null : Math.round(ms), bytes, note });

const until = async <T>(read: () => T | undefined | false | Promise<T | undefined | false>, ms: number, what: string): Promise<T> => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) {
      return value;
    }
    await sleep(25);
  }
  throw new Error(`timed out waiting for ${what}`);
};

const orgRoleOf = async (db: FakeDb, userId: string) => {
  const { data } = await db.from('orgs_members').select('role').eq('org_id', ORG).eq('user_id', userId).maybeSingle();

  return (data as { role: never } | null)?.role ?? null;
};

class Tapped extends WebSocket {
  static all: Tapped[] = [];
  rx = 0;
  tx = 0;

  constructor(url: string, protocols?: string[] | null, options?: object) {
    super(url, protocols ?? [], options);
    Tapped.all.push(this);
    this.on('message', (data: Buffer) => void (this.rx += data.length));
  }

  override send(data: unknown, ...rest: unknown[]): void {
    this.tx += Buffer.byteLength(String(data));
    (super.send as (...args: unknown[]) => void)(data, ...rest);
  }
}

describe('a client attaches to a real host, leaves and comes back', () => {
  let relay: Relay;
  let web: Server;
  let webUrl = '';
  let db: FakeDb;
  let hostId = '';
  let home = '';
  let scratch = '';
  let project = '';
  let runs = '';
  let shims = '';
  let cli: ChildProcess | null = null;
  let cliLog: string[] = [];

  const apiFor = (userId: string): Api => ({ base: webUrl, token: `jwt-${userId}`, send: webFetch });

  async function route(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const user = (request.headers.get('authorization') ?? '').replace('Bearer jwt-', '');
    const asHost = url.pathname.match(/^\/api\/v1\/hosts\/([a-z0-9]+)\/(token|owner|attach)$/);
    const proof = request.headers.get(PROOF_HEADER) ?? '';
    if (asHost?.[2] === 'token') {
      const issued = await issueHostToken(db, { id: asHost[1], proof }, new Date());
      const refusals: Record<Exclude<Link, Link.Token>, number> = { [Link.Refused]: 401, [Link.Waiting]: 202, [Link.RemoteOff]: 403, [Link.Revoked]: 410, [Link.NotConfigured]: 500 };

      return issued.link === Link.Token ? Response.json({ token: issued.token, origin: issued.origin, expiresIn: issued.expiresIn }) : Response.json({}, { status: refusals[issued.link] });
    }
    if (asHost?.[2] === 'owner') {
      const body = (await request.json().catch(() => ({}))) as { grant?: string; userId?: string };
      const asked = await checkOwner(db, { id: asHost[1], proof, grant: body.grant, userId: body.userId }, new Date());

      return asked.owner === Owner.Yes ? Response.json({ userId: asked.userId, grantId: asked.grantId }) : Response.json({ error: 'not_the_owner' }, { status: 403 });
    }
    if (!user || !db.tables.orgs_members.some((member) => member.user_id === user)) {
      return new Response('{}', { status: HTTP_UNAUTHORIZED });
    }
    if (asHost?.[2] === 'attach') {
      const host = await hostFor(db, asHost[1], ORG);
      const verdict = host && admit({ host, userId: user, orgRole: await orgRoleOf(db, user), member: await memberOf(db, host.id, user) });
      if (!host || !verdict || verdict.admission !== Admission.Admitted) {
        return Response.json({ error: verdict ? verdict.admission : 'host_not_found' }, { status: 403 });
      }
      const attached = await attachTo(db, host, user, verdict.role);

      return Response.json({ url: attached!.url, role: verdict.role, expiresIn: CLIENT_TOKEN_TTL_S, hostKey: attached!.hostKey, ownerGrant: attached!.ownerGrant });
    }

    return new Response('{}', { status: HTTP_NOT_FOUND });
  }

  async function serve(incoming: IncomingMessage, outgoing: ServerResponse) {
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) {
      chunks.push(chunk as Buffer);
    }
    const body = Buffer.concat(chunks);
    const request = new Request(`${webUrl}${incoming.url}`, { method: incoming.method, headers: incoming.headers as Record<string, string>, ...(body.length ? { body } : {}) });
    const response = await route(request).catch((error) => Response.json({ error: String(error) }, { status: 500 }));
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  }

  function startHost() {
    cliLog = [];
    const path = `${shims}:/usr/bin:/bin`;
    cli = spawn(process.execPath, [CLI, 'host'], {
      cwd: project,
      env: { PATH: path, HOME: home, FEEGA_HOME: home, FEEGA_RUNS_DIR: runs, FEEGA_WEB_URL: webUrl, FEEGA_RELAY_URL: `ws://${LOOPBACK}:${relay.port}/host`, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_ATTACH_LOG_BYTES: String(LOG_LIMIT_BYTES) },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    cli.stdout?.on('data', (chunk) => cliLog.push(String(chunk)));
    cli.stderr?.on('data', (chunk) => cliLog.push(String(chunk)));

    return until(() => cliLog.join('').includes('connected, your team can open this host'), HOST_READY_MS, `the host to link (log: ${cliLog.join('').slice(-800)})`);
  }

  const descendants = (pid: number): number[] => {
    const found = spawnSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean).map(Number);

    return found.flatMap((child) => [child, ...descendants(child)]);
  };

  const supervisorPids = (): number[] =>
    readdirSync(runs)
      .filter((name) => name.endsWith('.json') && !name.endsWith('.spec.json'))
      .flatMap((name) => {
        try {
          return [(JSON.parse(readFileSync(join(runs, name), 'utf8')) as { pid: number }).pid];
        } catch {
          return [];
        }
      });

  const kill = (pids: number[]) => pids.forEach((pid) => void (() => { try { process.kill(pid, 'SIGKILL'); } catch { return; } })());

  async function crashHost() {
    const pid = cli!.pid!;
    const supervisors = supervisorPids();
    const family = [...descendants(pid), ...supervisors.flatMap((each) => [each, ...descendants(each)])];
    kill([pid, ...family]);
    await until(() => cli!.exitCode !== null || cli!.signalCode !== null, 10_000, 'the host to die');
    cli = null;
  }

  class Member {
    readonly attacher = new Attacher();
    readonly delivered: Wire[] = [];
    readonly seqs: number[] = [];
    outcome: Outcome | null = null;
    readySeq = 0;
    link: Awaited<ReturnType<typeof openSocket>> | null = null;
    socket: Tapped | null = null;

    constructor(readonly user: string) {}

    async connect(): Promise<{ ms: number; rx: number; tx: number }> {
      const began = performance.now();
      const before = Tapped.all.length;
      const ticket = await attachHost(apiFor(this.user), hostId);
      const link = await openSocket(await relayLinkOf(ticket.url, webFetch));
      this.socket = Tapped.all[before] ?? null;
      link.listen((message: Wire) => {
        typeof message[SEQ_KEY] === 'number' && this.seqs.push(message[SEQ_KEY]);
        if (message.kind === AttachKind.Ready) {
          this.readySeq = message.seq;
        }
      });
      const { outcome, link: attached } = await this.attacher.attach(link);
      this.outcome = outcome;
      this.link = attached as never;
      attached.listen((message) => void this.delivered.push(message));
      await until(() => (this.seqs.at(-1) ?? 0) >= this.readySeq || outcome === Outcome.Rebuild || outcome === Outcome.Fresh, 10_000, 'the replay to arrive');
      const ms = performance.now() - began;
      await sleep(50);

      return { ms, rx: this.socket?.rx ?? 0, tx: this.socket?.tx ?? 0 };
    }

    say(message: Wire) {
      this.link!.send(message);
    }

    cut() {
      this.socket?.terminate();
    }

    ofKind(kind: string) {
      return this.delivered.filter((message) => message.kind === kind);
    }
  }

  const edit = (value: string): Wire => ({ kind: 'edit', ask: { at: CARD_AT, prop: LiveProp.Text, value } });

  const edited = (member: Member) => member.ofKind('edited').filter((message) => message.ok === true).length;

  const contiguous = (seqs: number[]) => seqs.every((seq, at) => at === 0 || seq === seqs[at - 1] + 1);

  beforeAll(async () => {
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = Tapped;
    relay = await bootRelay();
    web = createServer((incoming, outgoing) => void serve(incoming, outgoing));
    await new Promise<void>((resolve) => web.listen(0, LOOPBACK, resolve));
    webUrl = `http://${LOOPBACK}:${(web.address() as AddressInfo).port}`;
    mocks.env.RELAY_SIGNING_SECRET = SECRET;
    mocks.env.OWNER_GRANT_SECRET = OWNER_SECRET;
    mocks.env.RELAY_HTTP_URL = `http://${LOOPBACK}:${relay.port}`;
    mocks.env.SESSION_ORIGIN_TEMPLATE = `http://{sid}.localhost:${relay.port}`;

    scratch = mkdtempSync(join(tmpdir(), 'feega-attach-e2e-'));
    home = join(scratch, 'home');
    mkdirSync(home);
    runs = mkdtempSync('/tmp/fr-');
    shims = join(scratch, 'bin');
    mkdirSync(shims);
    writeFileSync(join(shims, 'opencode'), `#!/bin/sh\nexec "${process.execPath}" "${FAKE_AGENT}" "$@"\n`);
    chmodSync(join(shims, 'opencode'), 0o755);
    project = join(scratch, 'site');
    cpSync(FIXTURE, project, { recursive: true });
    const run = (...args: string[]) => execFileSync('git', args, { cwd: project, env: { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null' } });
    run('init', '-q', '-b', 'main');
    writeFileSync(join(project, '.gitignore'), '.feega\nnode_modules\n');
    run('add', '-A');
    run('commit', '-q', '-m', 'Site');

    db = fakeDb({
      orgs_members: [
        { org_id: ORG, user_id: OWNER, role: 'owner' },
        { org_id: ORG, user_id: EDITOR, role: 'developer' },
        { org_id: ORG, user_id: VIEWER, role: 'developer' }
      ],
      profiles: [
        { id: OWNER, name: 'Ada', email: 'ada@x.test' },
        { id: EDITOR, name: 'Bob', email: 'bob@x.test' },
        { id: VIEWER, name: 'Vic', email: 'vic@x.test' }
      ],
      hosts: [],
      host_members: []
    });

    const keys = await hostFiles(home).key();
    const started = await startPairing(db, { orgId: ORG, userId: OWNER, name: 'Studio Mac', publicKey: keys.publicKey, platform: 'darwin', version: '0.0.0' }, new Date());
    if (started.pairing !== Pairing.Started) {
      throw new Error('pairing did not start');
    }
    hostId = started.id;
    await confirmPairing(db, { orgId: ORG, userId: OWNER, code: started.code, remote: true }, new Date());
    db.tables.host_members.push({ host_id: hostId, org_id: ORG, user_id: VIEWER, role: 'viewer', removed_at: null });
    await hostFiles(home).write({ id: hostId, name: 'Studio Mac', web: webUrl, relay: `ws://${LOOPBACK}:${relay.port}/host`, roots: [project], caps: { agents: true, terminal: false } });

    if (!existsSync(CLI)) {
      throw new Error('npx/dist is not built: run npm run build in npx/');
    }
    await startHost();
    await sleep(500);
  }, BOOT_MS + HOST_READY_MS + 20_000);

  afterAll(async () => {
    RESULTS && writeFileSync(RESULTS, JSON.stringify(proofs, null, 2));
    console.log(`PROOF ${JSON.stringify(proofs)}`);
    cli && kill([cli.pid!, ...descendants(cli.pid!), ...supervisorPids()]);
    relay?.stop();
    web?.close();
    web?.closeAllConnections();
    scratch && rmSync(scratch, { recursive: true, force: true });
    runs && rmSync(runs, { recursive: true, force: true });
  });

  let bob: Member;
  let ada: Member;
  let vic: Member;

  it('lets two members edit at once: an edit from one lands in the source and shows in the other', async () => {
    ada = new Member(OWNER);
    bob = new Member(EDITOR);
    const first = await ada.connect();
    const second = await bob.connect();
    ada.say({ kind: 'ready' });
    bob.say({ kind: 'ready' });
    await sleep(1500);
    const cold = { rx: bob.socket!.rx, tx: bob.socket!.tx };

    ada.say({ kind: 'selected', at: { file: CARD, line: 4, col: 10 } });
    ada.say({ kind: 'cursor', at: { x: 40, y: 50 } });
    ada.say(edit('Edit one'));

    await until(() => readFileSync(join(project, CARD), 'utf8').includes('Edit one'), 8000, 'the edit to reach the source');
    await until(() => edited(bob) >= 1, 8000, 'the other member to see it');
    expect(ada.outcome).toBe(Outcome.Fresh);
    expect(bob.outcome).toBe(Outcome.Fresh);
    await until(() => bob.ofKind('peers').some((message) => JSON.stringify(message).includes(CARD_AT)), 8000, 'the selection of the other member');
    expect(JSON.stringify(ada.ofKind('peers'))).not.toContain('"userId":"ada"');
    record('first attach, then ready (full state)', second.ms, cold.rx + cold.tx, `bytes after the state burst, ada attached in ${Math.round(first.ms)} ms`);
  });

  it('keeps a viewer from editing and from running agents, on the host, and an editor from running agents', async () => {
    vic = new Member(VIEWER);
    await vic.connect();
    const before = readFileSync(join(project, CARD), 'utf8');

    vic.say(edit('Vic was here'));
    vic.say({ kind: 'ai-send', text: 'slow 1000', context: null, images: [] });
    bob.say({ kind: 'ai-send', text: 'slow 1000', context: null, images: [] });
    await until(() => vic.ofKind('edited').length >= 2 && bob.ofKind('edited').some((message) => message.reason === 'only the owner runs agents on this host'), 8000, 'the refusals');

    expect(vic.ofKind('edited').map((message) => message.reason)).toEqual(['viewers cannot edit', 'viewers cannot run agents']);
    expect(readFileSync(join(project, CARD), 'utf8')).toBe(before);
  });

  it('brings a member back after a 5 second cut with exactly what it missed, once and in order', async () => {
    const seen = edited(bob);
    const seqBefore = bob.seqs.length;
    bob.cut();
    await sleep(200);
    ada.say(edit('Edit while Bob is away'));
    await until(() => readFileSync(join(project, CARD), 'utf8').includes('while Bob is away'), 8000, 'the edit');
    await sleep(CUT_SHORT_MS);

    const back = await bob.connect();

    expect(bob.outcome).toBe(Outcome.Resumed);
    expect(edited(bob)).toBe(seen + 1);
    expect(contiguous(bob.seqs)).toBe(true);
    expect(bob.seqs.length).toBeGreaterThan(seqBefore);
    record('back after a 5 s cut (1 edit missed)', back.ms, back.rx + back.tx, `${bob.seqs.length - seqBefore} events replayed`);
  }, 30_000);

  it('brings a member back after a 60 second cut', async () => {
    const seen = edited(bob);
    bob.cut();
    await sleep(200);
    ada.say(edit('Edit during the long cut'));
    await until(() => readFileSync(join(project, CARD), 'utf8').includes('long cut'), 8000, 'the edit');
    await sleep(CUT_LONG_MS);

    const back = await bob.connect();

    expect(bob.outcome).toBe(Outcome.Resumed);
    expect(edited(bob)).toBe(seen + 1);
    expect(contiguous(bob.seqs)).toBe(true);
    record('back after a 60 s cut (1 edit missed)', back.ms, back.rx + back.tx, '');
  }, CUT_LONG_MS + 30_000);

  it('asks a member to rebuild from a snapshot when it was away past the end of the log', async () => {
    const lastSeq = bob.seqs.at(-1)!;
    bob.cut();
    await sleep(200);
    let edits = 0;
    while (edits < 80) {
      edits += 1;
      ada.say(edit(`Burst ${edits} ${'x'.repeat(200)}`));
      await sleep(40);
    }
    await until(() => readFileSync(join(project, CARD), 'utf8').includes(`Burst ${edits}`), BURST_APPLIED_MS, 'the last edit');
    await sleep(500);

    const back = await bob.connect();

    expect(bob.outcome).toBe(Outcome.Rebuild);
    bob.say({ kind: 'ready' });
    const kinds = await until(() => (bob.delivered.length > 3 ? new Set(bob.delivered.map((message) => message.kind)) : undefined), 8000, 'the state after the snapshot');
    expect(kinds.size).toBeGreaterThan(2);
    expect(lastSeq).toBeGreaterThan(0);
    record(`back after the end of the log (${LOG_LIMIT_BYTES} B cap, ${edits} edits missed)`, back.ms, back.rx + back.tx, 'snapshot: the client rebuilds');
  }, BURST_APPLIED_MS + 30_000);

  it('survives 50 reconnections in a row, each one resuming without a gap or a repeat', async () => {
    const times: number[] = [];
    const bytes: number[] = [];
    const lost: string[] = [];
    let missed = 0;
    const adaSeen = edited(ada);
    const startAt = bob.seqs.length;
    for (let round = 1; round <= RECONNECTIONS; round += 1) {
      bob.cut();
      await sleep(100);
      if (round % 5 === 0) {
        ada.say(edit(`Round ${round}`));
        missed += 1;
        await until(() => readFileSync(join(project, CARD), 'utf8').includes(`Round ${round}`), 8000, `round ${round} on disk`);
        await until(() => edited(ada) >= round / 5 + adaSeen, 8000, `round ${round} confirmed to its author`);
      }
      const seenBefore = edited(bob);
      const back = await bob.connect();
      times.push(back.ms);
      bytes.push(back.rx + back.tx);
      bob.outcome === Outcome.Resumed || lost.push(`${round}:${bob.outcome}`);
      round % 5 === 0 && edited(bob) !== seenBefore + 1 && lost.push(`${round}:missing`);
    }

    expect(lost).toEqual([]);
    expect(contiguous(bob.seqs.slice(startAt - 1 < 0 ? 0 : startAt))).toBe(true);
    const sorted = [...times].sort((a, b) => a - b);
    record(`${RECONNECTIONS} reconnections in a row (${missed} with an edit missed)`, sorted[Math.floor(sorted.length / 2)], Math.round(bytes.reduce((sum, each) => sum + each, 0) / bytes.length), `median ms, mean bytes; max ${Math.round(sorted.at(-1)!)} ms, min ${Math.round(sorted[0])} ms`);
  }, 300_000);

  it('keeps the run record of a host killed in the middle of an agent turn, shows it Interrupted and does not start it again', async () => {
    const ports = (userId: string): ConnectPorts => ({
      lan: () => Promise.reject(new Error('not used')),
      link: () => Promise.reject(new Error('not used')),
      open: openSocket,
      relay: async (id) => {
        const ticket = await attachHost(apiFor(userId), id);

        return relayLinkOf(ticket.url, webFetch, ticket.ownerGrant);
      }
    });
    const outbox = () => {
      let held: string | null = null;

      return Outbox.open({ load: async () => held, save: async (text) => void (held = text) }, () => `m${Math.random().toString(36).slice(2)}`);
    };
    const ownerLink = async () => connect({ kind: ConnectionKind.Remote, hostId, name: 'Studio Mac' }, ports(OWNER), await outbox());

    const owner = await ownerLink();
    const chat = await owner.start('slow 120000', { provider: 'opencode' } as never);
    const events: string[] = [];
    owner.watch(chat, (event) => void events.push(JSON.stringify(event)));
    await until(() => events.some((line) => line.includes('start')), 60_000, 'the agent to be mid-turn');
    await until(() => supervisorPids().length > 0, 10_000, 'the supervisor to leave a record');
    const memberSeen = bob.seqs.at(-1)!;
    const files = () => readdirSync(runs).filter((name) => name.endsWith('.json') && !name.endsWith('.spec.json'));
    expect(files()).toHaveLength(1);
    owner.close();

    await crashHost();
    expect(files()).toHaveLength(1);
    const restarted = performance.now();
    await startHost();
    await sleep(1000);

    const after = await ownerLink();
    const rows = await after.listThreads();
    const saved = JSON.stringify(await after.history(chat));

    expect(rows.find((row: { id: string }) => row.id === chat)).toBeDefined();
    expect(saved).toContain('This answer was interrupted: Feega restarted. Your message was not sent again.');
    expect(saved.match(/slow 120000/g)).toHaveLength(1);
    expect(files()).toEqual([]);
    expect(descendants(cli!.pid!).some((pid) => spawnSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).stdout.includes('fake-acp-agent'))).toBe(false);
    record('host killed mid-turn, then restarted', performance.now() - restarted, null, 'run record kept, chat shows Interrupted, nothing started again');
    after.close();

    const back = await bob.connect();
    expect(bob.outcome).toBe(Outcome.Rebuild);
    expect(memberSeen).toBeGreaterThan(0);
    record('member back after the host restarted', back.ms, back.rx + back.tx, 'the host lost its log, so the client rebuilds from a snapshot');
  }, 240_000);
});
