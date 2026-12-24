process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

import { fakeDb, type FakeDb } from '../../src/lib/server/cloud/testing/fake-db';
import { Admission, admit } from '../../src/lib/server/cloud/host-access';
import { attachTo, CLIENT_TOKEN_TTL_S } from '../../src/lib/server/cloud/host-attach';
import { issueHostToken, Link } from '../../src/lib/server/cloud/host-link';
import { checkOwner, Owner } from '../../src/lib/server/cloud/host-owner';
import { PROOF_HEADER } from '../../packages/share-protocol/src/host-proof';
import { hostFor, memberOf } from '../../src/lib/server/cloud/host-registry';
import { listMachines } from '../../src/lib/server/cloud/machines';
import { confirmPairing, Pairing, startPairing } from '../../src/lib/server/cloud/host-pairing';
import { mintOwnerGrant } from '../../src/lib/server/cloud/owner-grant';
import { hostFiles } from '../../npx/src/host/files';
import { ConnectionKind, connect, type ConnectPorts } from '../../mobile/src/transport/connect';
import { Outbox } from '../../mobile/src/transport/outbox';
import { OwnerRefused } from '../../mobile/src/transport/owner-claim';
import { attachHost, listHosts, relayLinkOf, webFetch, type Api } from '../../mobile/src/transport/relay';
import { openSocket } from '../../mobile/src/transport/socket-link';
import { EventKind, Verdict, type ThreadEvent } from '../../mobile/src/transport/types';
import { createVariant } from '../../packages/source-map/src/variants-store';
import { ProposalState } from '../../inspect/src/host/proposals/proposal';
import { saveProposal } from '../../inspect/src/host/proposals/proposal-store';
import { BOOT_MS, LOOPBACK, SECRET, bootRelay, sleep, type Relay } from './rig';

const ORG = 'org-1';
const OWNER_SECRET = 'owner-only-e2e-secret';
const OWNER = 'ada';
const TEAMMATE = 'bob';
const ADMIN = 'cora';
const HOST_READY_MS = 90_000;
const QUIET_MS = 2500;
const CLAUDE_TURN_MS = 240_000;
const REAL_CLAUDE = process.env.FEEGA_E2E_CLAUDE === '1';
const CLI = join(__dirname, '../../npx/dist/cli.cjs');
const HTTP_NOT_FOUND = 404;
const HTTP_UNAUTHORIZED = 401;

const orgRoleOf = async (db: FakeDb, orgId: string, userId: string) => {
  const { data } = await db.from('orgs_members').select('role').eq('org_id', orgId).eq('user_id', userId).maybeSingle();

  return (data as { role: never } | null)?.role ?? null;
};

const until = async <T>(read: () => T | undefined | false | Promise<T | undefined | false>, ms: number, what: string): Promise<T> => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) {
      return value;
    }
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${what}`);
};

describe('the owner chats with an agent on their computer through the relay', () => {
  let relay: Relay;
  let web: Server;
  let webUrl = '';
  let db: FakeDb;
  let hostId = '';
  let home = '';
  let scratch = '';
  let project = '';
  let cli: ChildProcess | null = null;
  const cliLog: string[] = [];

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
    if (url.pathname === '/api/v1/hosts') {
      const machines = await listMachines(db, { orgId: ORG, userId: user, orgRole: await orgRoleOf(db, ORG, user) }, new Date());

      return Response.json({ machines });
    }
    if (asHost?.[2] === 'attach') {
      const host = await hostFor(db, asHost[1], ORG);
      const verdict = host && admit({ host, userId: user, orgRole: await orgRoleOf(db, ORG, user), member: await memberOf(db, host.id, user) });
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

  const ports = (userId: string): ConnectPorts => ({
    lan: () => Promise.reject(new Error('not used')),
    link: () => Promise.reject(new Error('not used')),
    open: openSocket,
    relay: async (id) => {
      const ticket = await attachHost(apiFor(userId), id);
      if (!ticket.ownerGrant) {
        throw new Error('no grant for this account');
      }

      return relayLinkOf(ticket.url, webFetch, ticket.ownerGrant);
    }
  });

  const memoryOutbox = () => {
    let held: string | null = null;

    return Outbox.open({ load: async () => held, save: async (text) => void (held = text) }, () => `m${Math.random().toString(36).slice(2)}`);
  };

  const ownerLink = async () => connect({ kind: ConnectionKind.Remote, hostId, name: 'Studio Mac' }, ports(OWNER), await memoryOutbox());

  beforeAll(async () => {
    class NativeLikeSocket extends WebSocket {
      constructor(url: string, protocols?: string[] | null, options?: object) {
        super(url, protocols ?? [], options);
      }
    }
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = NativeLikeSocket;
    relay = await bootRelay();
    web = createServer((incoming, outgoing) => void serve(incoming, outgoing));
    await new Promise<void>((resolve) => web.listen(0, LOOPBACK, resolve));
    webUrl = `http://${LOOPBACK}:${(web.address() as AddressInfo).port}`;
    mocks.env.RELAY_SIGNING_SECRET = SECRET;
    mocks.env.OWNER_GRANT_SECRET = OWNER_SECRET;
    mocks.env.RELAY_HTTP_URL = `http://${LOOPBACK}:${relay.port}`;
    mocks.env.SESSION_ORIGIN_TEMPLATE = `http://{sid}.localhost:${relay.port}`;

    scratch = mkdtempSync(join(tmpdir(), 'feega-owner-e2e-'));
    home = REAL_CLAUDE ? homedir() : scratch;
    if (REAL_CLAUDE && (await hostFiles(home).read())) {
      throw new Error('this account already has a host paired; refusing to overwrite it');
    }
    project = join(scratch, 'site');
    mkdirSync(project);
    writeFileSync(join(project, 'index.html'), '<!doctype html><title>e2e</title><h1>hello</h1>');

    db = fakeDb({
      orgs_members: [
        { org_id: ORG, user_id: OWNER, role: 'owner' },
        { org_id: ORG, user_id: TEAMMATE, role: 'developer' },
        { org_id: ORG, user_id: ADMIN, role: 'admin' }
      ],
      profiles: [
        { id: OWNER, name: 'Ada', email: 'ada@x.test' },
        { id: TEAMMATE, name: 'Bob', email: 'bob@x.test' },
        { id: ADMIN, name: 'Cora', email: 'cora@x.test' }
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
    await hostFiles(home).write({ id: hostId, name: 'Studio Mac', web: webUrl, relay: `ws://${LOOPBACK}:${relay.port}/host`, roots: [project], caps: { agents: true, terminal: false } });

    if (!existsSync(CLI)) {
      throw new Error('npx/dist is not built: run npm run build in npx/');
    }
    cli = spawn('node', [CLI, 'host'], { cwd: project, env: { ...process.env, HOME: home, FEEGA_WEB_URL: webUrl, FEEGA_RELAY_URL: `ws://${LOOPBACK}:${relay.port}/host`, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    cli.stdout?.on('data', (chunk) => cliLog.push(String(chunk)));
    cli.stderr?.on('data', (chunk) => cliLog.push(String(chunk)));
    await until(() => cliLog.join('').includes('connected, your team can open this host'), HOST_READY_MS, `the real host to link (log: ${cliLog.join('')})`);
    await sleep(500);
  }, BOOT_MS + HOST_READY_MS + 20_000);

  afterAll(async () => {
    cli?.kill('SIGTERM');
    relay?.stop();
    web?.close();
    web?.closeAllConnections();
    REAL_CLAUDE && home && (await hostFiles(home).forget());
    scratch && rmSync(scratch, { recursive: true, force: true });
  });

  it('lists the computer as online for the account', async () => {
    const hosts = await listHosts(apiFor(OWNER));

    expect(hosts).toEqual([expect.objectContaining({ id: hostId, name: 'Studio Mac', online: true })]);
  });

  it('opens the same transport as at home, and lists the chats of the computer', async () => {
    const transport = await ownerLink();

    expect(Array.isArray(await transport.listThreads())).toBe(true);
    transport.close();
  });

  it('gives a teammate, and an org admin, no grant and no chat', async () => {
    for (const user of [TEAMMATE, ADMIN]) {
      const ticket = await attachHost(apiFor(user), hostId);
      expect(ticket.ownerGrant).toBeNull();

      const target = await relayLinkOf(ticket.url, webFetch);
      const link = await openSocket(target);
      const heard: string[] = [];
      link.listen((message) => heard.push(message.kind));
      link.send({ kind: 'ai-list' });
      link.send({ kind: 'ai-send', text: 'run something', context: null, images: [], chat: 'x' });
      await sleep(QUIET_MS);

      expect(heard.filter((kind) => kind.startsWith('ai-') || kind === 'agent-runs')).toEqual([]);
      link.close?.();
    }
  });

  it('refuses a grant that is used twice, even from the owner', async () => {
    const ticket = await attachHost(apiFor(OWNER), hostId);
    const target = await relayLinkOf(ticket.url, webFetch, ticket.ownerGrant);
    const first = await openSocket(target);
    const second = await relayLinkOf((await attachHost(apiFor(OWNER), hostId)).url, webFetch, ticket.ownerGrant);

    await expect(openSocket(second)).rejects.toBeInstanceOf(OwnerRefused);
    first.close?.();
  });

  it('refuses a grant that expired, and one made with the key the relay holds', async () => {
    const ticket = await attachHost(apiFor(OWNER), hostId);
    const url = (await attachHost(apiFor(OWNER), hostId)).url;
    const old = await mintOwnerGrant(OWNER_SECRET, { hostId, userId: OWNER }, Date.now() - 120_000);
    const forged = await mintOwnerGrant(SECRET, { hostId, userId: OWNER }, Date.now());

    await expect(openSocket(await relayLinkOf(url, webFetch, old))).rejects.toBeInstanceOf(OwnerRefused);
    await expect(openSocket(await relayLinkOf((await attachHost(apiFor(OWNER), hostId)).url, webFetch, forged))).rejects.toBeInstanceOf(OwnerRefused);
    expect(ticket.ownerGrant).not.toBeNull();
  });

  it('says in words that a message is too big for the relay, and sends nothing', async () => {
    const transport = await ownerLink();

    await expect(transport.send('c1', 'x'.repeat(1_200_000))).rejects.toThrow(/too big/i);
    expect(Array.isArray(await transport.listThreads())).toBe(true);
    transport.close();
  });

  it('renews the 10 minute client token by attaching again, without losing the chat list', async () => {
    const before = await ownerLink();
    const chats = await before.listThreads();
    before.close();

    const after = await ownerLink();

    expect(await after.listThreads()).toEqual(chats);
    after.close();
  });

  it.skipIf(!REAL_CLAUDE)(
    'runs one real Claude turn through the relay, answering any permission it asks',
    async () => {
      const outside = join(tmpdir(), `feega-owner-e2e-outside-${Date.now()}.txt`);
      const transport = await ownerLink();
      const events: ThreadEvent[] = [];
      const chat = await transport.start(`Use the Write tool to create ${outside} containing the word owner-e2e-ok. Then reply with that word and nothing else.`);
      transport.watch(chat, (event) => events.push(event));

      const answered = new Set<string>();
      const answerAsked = async () => {
        for (const event of events) {
          if (event.kind === EventKind.Permission && !answered.has(event.id)) {
            answered.add(event.id);
            await transport.answer(chat, event.id, event.options.find((option) => option.allows)?.id ?? null);
          }
        }
      };
      const ended = () => events.some((event) => event.kind === EventKind.Finished || event.kind === EventKind.Failed);

      await until(async () => (await answerAsked(), ended()), CLAUDE_TURN_MS, 'the turn to finish');
      expect(events.some((event) => event.kind === EventKind.Failed)).toBe(false);
      await until(() => existsSync(outside), 20_000, 'the file the agent was allowed to write');
      expect(readFileSync(outside, 'utf8')).toContain('owner-e2e-ok');
      rmSync(outside, { force: true });
      transport.close();
    },
    CLAUDE_TURN_MS * 2
  );

  const proposalState = (id: string): string | null => {
    const file = join(project, '.feega', 'proposals', `${id}.json`);

    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')).state as string) : null;
  };

  const dataProposal = (id: string, at: string) => ({ id, agent: 'data', project: 'site', route: '/', line: `Look at ${id}`, variant: '', signal: { kind: 'data-health', fingerprint: id }, state: ProposalState.Ready, at, data: { finding: 'no-view', view: id, files: [{ path: `.feega/views/${id}.json`, content: '{}\n' }] } });

  it('settles a swiped no on the computer, and the card is gone from the list the phone reads', async () => {
    await saveProposal(project, dataProposal('swipe-one', '2026-12-23T10:00:00.000Z'));
    await saveProposal(project, dataProposal('swipe-two', '2026-12-23T10:01:00.000Z'));
    const transport = await ownerLink();
    expect((await transport.proposals()).map((card) => card.id)).toEqual(expect.arrayContaining(['swipe-one', 'swipe-two']));

    await transport.decide('swipe-one', Verdict.Discard);

    expect(proposalState('swipe-one')).toBe(ProposalState.Discarded);
    expect(proposalState('swipe-two')).toBe(ProposalState.Ready);
    expect((await transport.proposals()).map((card) => card.id)).not.toContain('swipe-one');
    transport.close();
  });

  it('hands the refusal of a discard back to the phone with its reason, and leaves the card ready', async () => {
    const made = await createVariant(project, { name: 'Bold', routes: ['/'] });
    await saveProposal(project, { id: 'stuck', agent: 'Designer', project: 'site', route: '/', line: 'Bolder hero', variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: '2026-12-23T10:02:00.000Z' });
    const variants = join(project, '.feega', 'variants');
    chmodSync(variants, 0o555);
    const transport = await ownerLink();
    await transport.proposals();

    try {
      await expect(transport.decide('stuck', Verdict.Discard)).rejects.toThrow(/.+/);
      expect(proposalState('stuck')).toBe(ProposalState.Ready);
    } finally {
      chmodSync(variants, 0o755);
      transport.close();
    }
  });

  it('cuts the owner at once when remote access is switched off, and refuses a new attach', async () => {
    const transport = await ownerLink();
    let closed = false;
    transport.closed(() => (closed = true));

    db.tables.hosts[0].remote_enabled = false;

    await until(() => closed, 40_000, 'the owner socket to be cut');
    expect((await attachHostStatus(OWNER)).status).toBe(403);
  }, 60_000);

  async function attachHostStatus(user: string) {
    return fetch(`${webUrl}/api/v1/hosts/${hostId}/attach`, { method: 'POST', headers: { authorization: `Bearer jwt-${user}` } });
  }
});
