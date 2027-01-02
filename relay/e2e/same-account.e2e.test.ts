process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { spawn, type ChildProcess } from 'node:child_process';
import { connect as dial, createServer as createWire, type Server as NetServer, type Socket } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

import { fakeDb, type FakeDb } from '../../src/lib/server/cloud/testing/fake-db';
import { Admission, admit } from '../../src/lib/server/cloud/host-access';
import { attachTo, CLIENT_TOKEN_TTL_S } from '../../src/lib/server/cloud/host-attach';
import { issueHostToken, Link } from '../../src/lib/server/cloud/host-link';
import { checkOwner, Owner } from '../../src/lib/server/cloud/host-owner';
import { confirmPairing, Pairing, startPairing } from '../../src/lib/server/cloud/host-pairing';
import { hostFor, memberOf } from '../../src/lib/server/cloud/host-registry';
import { listMachines, setHostRemote, setHostShared } from '../../src/lib/server/cloud/machines';
import { PROOF_HEADER } from '../../packages/share-protocol/src/host-proof';
import { fileStorage, openBook } from '../../inspect/src/host/phone/device-book';
import { connectOwnComputer } from '../../mobile/src/transport/auto-connect';
import { ConnectionKind, connect, type ConnectPorts } from '../../mobile/src/transport/connect';
import type { HostTransport } from '../../mobile/src/transport/host';
import { Outbox } from '../../mobile/src/transport/outbox';
import { phoneOwner } from '../../mobile/src/transport/phone-owner';
import { attachHost, listHosts, relayLinkOf, webFetch, type Api } from '../../mobile/src/transport/relay';
import { openSocket } from '../../mobile/src/transport/socket-link';
import { shareClient } from '../../inspect/src/host/share/client';
import { BOOT_MS, LOOPBACK, SECRET, bootRelay, hostTicket, sleep, type Relay } from './rig';

const ORG = 'org-1';
const OWNER_SECRET = 'owner-only-e2e-secret';
const OWNER = 'ada';
const OTHER = 'bob';
const WAIT_MS = 60_000;
const ASLEEP_MS = 40_000;
const BACK_WITHIN_MS = 8_000;
const NETWORK_BACK_MS = 4_000;
const CLI = join(__dirname, '../../npx/dist/cli.cjs');
const HTTP_NOT_FOUND = 404;
const HTTP_UNAUTHORIZED = 401;
const SESSION_FAR_S = 4_000_000_000;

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

describe('the same account on computer and phone connects with no code', () => {
  let relay: Relay;
  let wire: NetServer;
  const wired = new Set<[Socket, Socket]>();
  let networkDownUntil = 0;
  let web: Server;
  let webUrl = '';
  let db: FakeDb;
  let scratch = '';
  let home = '';
  let settings = '';
  let cli: ChildProcess | null = null;
  let startComputer = () => {};
  let phone: HostTransport | null = null;
  const cliLog: string[] = [];
  const secrets = new Map<string, string>();
  const store = { get: async (key: string) => secrets.get(key) ?? null, set: async (key: string, value: string) => void secrets.set(key, value), remove: async (key: string) => void secrets.delete(key) };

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
    if (url.pathname === '/api/v1/me/hosts/pair') {
      const body = (await request.json()) as { name: string; publicKey: string };
      const started = await startPairing(db, { orgId: ORG, userId: user, ...body }, new Date());

      return started.pairing === Pairing.Started ? Response.json({ id: started.id, code: started.code }) : Response.json({ error: started.pairing }, { status: 400 });
    }
    if (url.pathname === '/api/v1/me/hosts/pair/confirm') {
      const body = (await request.json()) as { code: string };
      const confirmed = await confirmPairing(db, { orgId: ORG, userId: user, code: body.code, remote: true }, new Date());

      return Response.json({}, { status: confirmed.pairing === Pairing.Paired ? 200 : 400 });
    }
    const mine = url.pathname.match(/^\/api\/v1\/me\/hosts\/([a-z0-9]+)$/);
    if (mine && request.method === 'PATCH') {
      const host = await hostFor(db, mine[1], ORG);
      const body = (await request.json()) as { remote?: boolean; shared?: boolean };
      typeof body.remote === 'boolean' && (await setHostRemote(db, host!, body.remote));
      typeof body.shared === 'boolean' && (await setHostShared(db, host!, body.shared));

      return Response.json({ ok: true });
    }
    if (mine && request.method === 'DELETE') {
      await db.from('hosts').update({ revoked_at: new Date().toISOString() }).eq('id', mine[1]);

      return Response.json({ ok: true });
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

  const goDeaf = (pair: [Socket, Socket]) => {
    const [near, far] = pair;
    wired.delete(pair);
    near.unpipe(far);
    far.unpipe(near);
    near.resume();
    far.resume();
  };

  async function serve(incoming: IncomingMessage, outgoing: ServerResponse) {
    if (Date.now() < networkDownUntil && incoming.url?.endsWith('/token')) {
      return void incoming.socket.destroy();
    }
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

  const ports: ConnectPorts = {
    lan: () => Promise.reject(new Error('not used')),
    link: () => Promise.reject(new Error('not used')),
    open: openSocket,
    relay: async (hostId) => {
      const ticket = await attachHost(apiFor(OWNER), hostId);
      const target = await relayLinkOf(ticket.url, webFetch, ticket.ownerGrant);
      const { device, claimed } = await phoneOwner(store, hostId, null, 'Ada iPhone');

      return { ...target, owner: { ...target.owner!, device, claimed } };
    }
  };

  const memoryOutbox = () => {
    let held: string | null = null;

    return Outbox.open({ load: async () => held, save: async (text) => void (held = text) }, () => `m${Math.random().toString(36).slice(2)}`);
  };

  const open = async (hostId: string) => connect({ kind: ConnectionKind.Remote, hostId, name: 'Studio Mac' }, ports, await memoryOutbox());

  const computerIsOn = () =>
    until(async () => (await listHosts(apiFor(OWNER)))[0]?.online, WAIT_MS, 'the computer').catch((error) => {
      throw new Error(`${error.message}\nlog: ${cliLog.join('')}`);
    });

  const signIn = (userId: string) => {
    mkdirSync(join(home, '.config/feega'), { recursive: true });
    writeFileSync(join(home, '.config/feega/session.json'), JSON.stringify({ access_token: `jwt-${userId}`, refresh_token: 'r', expires_at: SESSION_FAR_S, user: { id: userId, email: `${userId}@x.test` } }));
  };

  const connectByItself = async () => {
    const why: string[] = [];
    await connectOwnComputer({ hosts: () => listHosts(apiFor(OWNER)), store, use: async (host) => void (phone = await open(host.id)), scanFirst: (note) => void why.push(note), still: () => true });

    return why;
  };

  beforeAll(async () => {
    class NativeLikeSocket extends WebSocket {
      constructor(url: string, protocols?: string[] | null, options?: object) {
        super(url, protocols ?? [], options);
      }
    }
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = NativeLikeSocket;
    relay = await bootRelay();
    wire = createWire((near) => {
      const far = dial(relay.port, LOOPBACK);
      const pair: [Socket, Socket] = [near, far];
      wired.add(pair);
      for (const socket of pair) {
        socket.on('error', () => undefined);
        socket.on('close', () => wired.delete(pair) && pair.forEach((each) => each.destroy()));
      }
      if (Date.now() < networkDownUntil) {
        return void near.destroy();
      }
      near.pipe(far).pipe(near);
    });
    await new Promise<void>((resolve) => wire.listen(0, LOOPBACK, resolve));
    web = createServer((incoming, outgoing) => void serve(incoming, outgoing));
    await new Promise<void>((resolve) => web.listen(0, LOOPBACK, resolve));
    webUrl = `http://${LOOPBACK}:${(web.address() as AddressInfo).port}`;
    mocks.env.RELAY_SIGNING_SECRET = SECRET;
    mocks.env.OWNER_GRANT_SECRET = OWNER_SECRET;
    mocks.env.RELAY_HTTP_URL = `http://${LOOPBACK}:${relay.port}`;
    mocks.env.SESSION_ORIGIN_TEMPLATE = `http://{sid}.localhost:${relay.port}`;

    scratch = realpathSync(mkdtempSync(join(tmpdir(), 'feega-account-e2e-')));
    home = join(scratch, 'home');
    settings = join(scratch, 'settings.json');
    const project = join(scratch, 'site');
    const other = join(scratch, 'studio');
    for (const dir of [home, project, join(other, '.feega/chats')]) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(join(project, 'index.html'), '<!doctype html><title>e2e</title><h1>hello</h1>');
    writeFileSync(join(other, '.feega/chats/index.json'), JSON.stringify({ c1: { id: 'c1', agent: 'claude', slug: null, title: 'Make the hero headline bigger', createdAt: Date.now(), updatedAt: Date.now(), archived: false } }));
    writeFileSync(join(scratch, 'recents.json'), JSON.stringify({ recents: [other] }));
    writeFileSync(settings, '{}');
    signIn(OWNER);

    db = fakeDb({
      orgs_members: [
        { org_id: ORG, user_id: OWNER, role: 'owner' },
        { org_id: ORG, user_id: OTHER, role: 'developer' }
      ],
      profiles: [
        { id: OWNER, name: 'Ada', email: 'ada@x.test' },
        { id: OTHER, name: 'Bob', email: 'bob@x.test' }
      ],
      hosts: [],
      host_members: []
    });

    if (!existsSync(CLI)) {
      throw new Error('npx/dist is not built: run npm run build in npx/');
    }
    const env = { PATH: process.env.PATH, HOME: home, FEEGA_WEB_URL: webUrl, FEEGA_RELAY_URL: `ws://${LOOPBACK}:${(wire.address() as AddressInfo).port}/host`, FEEGA_DESKTOP_SETTINGS: join(scratch, 'recents.json'), FEEGA_SETTINGS_FILE: settings, FEEGA_STOP_ON_STDIN_END: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
    startComputer = () => {
      cli = spawn(process.execPath, [CLI, project, '--no-open', '--port', '0'], { cwd: project, env, stdio: ['pipe', 'pipe', 'pipe'] });
      cli.stdout?.on('data', (chunk) => cliLog.push(String(chunk)));
      cli.stderr?.on('data', (chunk) => cliLog.push(String(chunk)));
    };
    startComputer();
    await computerIsOn();
    await sleep(1000);
  }, BOOT_MS + WAIT_MS + 20_000);

  afterAll(() => {
    phone?.close();
    cli?.kill('SIGTERM');
    relay?.stop();
    wire?.close();
    wired.forEach((pair) => pair.forEach((socket) => socket.destroy()));
    web?.close();
    web?.closeAllConnections();
    scratch && rmSync(scratch, { recursive: true, force: true, maxRetries: 10 });
  });

  it('shows the chats of the computer after sign in, with nothing scanned', async () => {
    expect(await connectByItself()).toEqual([]);

    expect((await phone!.listThreads()).map((thread) => thread.title)).toContain('Make the hero headline bigger');
  });

  it('serves no page to a browser of the account while no code was shown', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    const ticket = await attachHost(apiFor(OWNER), host.id);
    const entered = await fetch(ticket.url, { redirect: 'manual' });
    const cookie = entered.headers.get('set-cookie')!.split(';')[0];

    const page = await fetch(new URL('/', ticket.url), { headers: { cookie } });

    expect(page.status).not.toBe(200);
    expect(await page.text()).not.toContain('<html');
  });

  it('gives another account of the team nothing', async () => {
    const [host] = await listHosts(apiFor(OWNER));

    expect((await attachHost(apiFor(OTHER), host.id)).ownerGrant).toBeNull();
  });

  it('keeps a removed phone out', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    const book = await openBook(fileStorage(join(home, '.config/feega/phone-pairing.json')));
    const [device] = book.devices();
    phone!.close();
    book.revoke(device.id);
    await store.remove(`feega.phone-device.${host.id}`);

    await expect(open(host.id)).rejects.toThrow('Scan the code on your computer to connect it.');
    expect(book.devices()).toEqual([]);
  });

  it('refuses a new phone while the switch is off, and takes it when on', async () => {
    secrets.clear();
    const [host] = await listHosts(apiFor(OWNER));
    writeFileSync(settings, JSON.stringify({ 'feega.devices.connectAutomatically': false }));
    await sleep(8000);

    await expect(open(host.id)).rejects.toThrow();

    writeFileSync(settings, '{}');
    await sleep(8000);
    phone = await open(host.id);
    phone.close();
  }, 60_000);

  const endAsBefore = async (hostId: string) => {
    const older = shareClient({ relayUrl: `ws://${LOOPBACK}:${relay.port}/host`, hostToken: await hostTicket(hostId), editorUrl: webUrl, visitorOrigin: webUrl });
    await older.ready;
    older.close();
  };

  it('comes back after an older Feega closed its address', async () => {
    const [old] = await listHosts(apiFor(OWNER));
    const stopped = new Promise((resolve) => cli!.once('exit', resolve));
    cli!.kill('SIGTERM');
    await stopped;
    await endAsBefore(old.id);
    await sleep(500);
    startComputer();

    const replaced = await until(async () => (await listHosts(apiFor(OWNER))).find((host) => host.id !== old.id && host.online), WAIT_MS, 'a new address');
    await sleep(1000);
    secrets.clear();
    phone = await open(replaced.id);

    expect((await phone.listThreads()).map((thread) => thread.title)).toContain('Make the hero headline bigger');
    expect((await listHosts(apiFor(OWNER))).map((host) => host.id)).toEqual([replaced.id]);
  }, 90_000);

  const msUntilChats = async (hostId: string) => {
    const from = Date.now();
    await until(async () => {
      phone?.close();
      phone = await open(hostId).catch(() => null);
      const threads = await phone?.listThreads().catch(() => []);

      return threads?.some((thread) => thread.title === 'Make the hero headline bigger');
    }, WAIT_MS, 'the chats again').catch(async (error) => {
      throw new Error(`${error.message}\nlog: ${cliLog.join('')}`);
    });

    return Date.now() - from;
  };

  it('is back within seconds after the computer slept and lost the relay', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    cli!.kill('SIGSTOP');
    [...wired].forEach(goDeaf);
    await sleep(ASLEEP_MS);

    networkDownUntil = Date.now() + NETWORK_BACK_MS;
    cli!.kill('SIGCONT');
    const ms = await msUntilChats(host.id);

    expect(ms - NETWORK_BACK_MS).toBeLessThan(BACK_WITHIN_MS);
  }, 180_000);

  it('is back within seconds after the computer was killed and started again', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    const stopped = new Promise((resolve) => cli!.once('exit', resolve));
    cli!.kill('SIGKILL');
    await stopped;

    startComputer();
    const ms = await msUntilChats(host.id);

    expect(ms).toBeLessThan(BACK_WITHIN_MS);
  }, 180_000);

  it('closes the link when the computer signs out', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    rmSync(join(home, '.config/feega/session.json'));
    await sleep(8000);

    await expect(open(host.id)).rejects.toThrow();
  }, 60_000);
});
