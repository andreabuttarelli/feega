process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { connect as dial, createServer as createWire, type Server as NetServer, type Socket } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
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
import { openEditorSession } from '../../mobile/src/editor/session';
import { phoneOwner, visitProof } from '../../mobile/src/transport/phone-owner';
import { attachHost, listHosts, relayLinkOf, webFetch, type Api } from '../../mobile/src/transport/relay';
import { openSocket } from '../../mobile/src/transport/socket-link';
import { reachIn, reachedLine, secretLine } from '../../inspect/src/host/peer/desk-lines';
import { folderLine } from '../../npx/src/folder-line';
import { dirKey } from '../../inspect/src/host/chats/all-chats';
import { Keeper } from '../../mobile/src/transport/reconnect';
import { NO_PROJECT } from '../../mobile/src/transport/types';
import { shareClient } from '../../inspect/src/host/share/client';
import { EDITOR_SOCKET_PATH } from '../../packages/share-protocol/src/visitor';
import { BOOT_MS, LOOPBACK, SECRET, bootRelay, hostTicket, sleep, type Relay } from './rig';

const ORG = 'org-1';
const OWNER_SECRET = 'owner-only-e2e-secret';
const OWNER = 'ada';
const OTHER = 'bob';
const WAIT_MS = 60_000;
const ASLEEP_MS = 40_000;
const BACK_WITHIN_MS = 8_000;
const NETWORK_BACK_MS = 4_000;
const agentFinishingOn = (signal: string) => `#!/usr/bin/env node
const out = (message) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\\n');
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === 'session/prompt') {
    out({ method: 'session/update', params: { sessionId: params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'half of the answer' } } } });
    const end = () => out({ id, result: { stopReason: 'end_turn' } });
    if (!line.includes('long question')) {
      return end();
    }
    const waiting = setInterval(() => {
      if (require('node:fs').existsSync(${JSON.stringify(signal)})) {
        clearInterval(waiting);
        out({ method: 'session/update', params: { sessionId: params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: ' and the rest of it' } } } });
        end();
      }
    }, 100);
    return;
  }
  id !== undefined && out({ id, result: method === 'initialize' ? { protocolVersion: 1, agentCapabilities: {} } : { sessionId: 'one' } });
});
`;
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
  let startComputer = (..._args: string[]) => {};
  let launch = (_dir: string, _args: string[], _more?: NodeJS.ProcessEnv): ChildProcess => null as never;
  const others: ChildProcess[] = [];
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
      const { device } = (await request.json().catch(() => ({}))) as { device?: string };
      const attached = await attachTo(db, host, user, verdict.role, device);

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
    mkdirSync(join(scratch, 'bin'), { recursive: true });
    symlinkSync(process.execPath, join(scratch, 'bin/node'));
    writeFileSync(join(scratch, 'bin/opencode'), agentFinishingOn(join(scratch, 'finish')), { mode: 0o755 });
    symlinkSync(realpathSync(join(dirname(process.execPath), 'npm')), join(scratch, 'bin/npm'));
    const env = { PATH: [join(scratch, 'bin'), '/usr/bin', '/bin'].join(':'), HOME: home, FEEGA_WEB_URL: webUrl, FEEGA_RELAY_URL: `ws://${LOOPBACK}:${(wire.address() as AddressInfo).port}/host`, FEEGA_DESKTOP_SETTINGS: join(scratch, 'recents.json'), FEEGA_SETTINGS_FILE: settings, FEEGA_STOP_ON_STDIN_END: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
    launch = (dir, args, more = {}) => {
      const child = spawn(process.execPath, [CLI, ...args, '--no-open', '--port', '0'], { cwd: dir, env: { ...env, ...more }, stdio: ['pipe', 'pipe', 'pipe'] });
      child.stdout?.on('data', (chunk) => cliLog.push(String(chunk)));
      child.stderr?.on('data', (chunk) => cliLog.push(String(chunk)));

      return child;
    };
    startComputer = (...args) => {
      cli = launch(project, args.length ? args : [project]);
    };
    startComputer();
    await computerIsOn();
    await sleep(1000);
  }, BOOT_MS + WAIT_MS + 20_000);

  afterAll(() => {
    phone?.close();
    cli?.kill('SIGTERM');
    others.forEach((child) => child.kill('SIGKILL'));
    relay?.stop();
    wire?.close();
    wired.forEach((pair) => pair.forEach((socket) => socket.destroy()));
    web?.close();
    web?.closeAllConnections();
    scratch && spawnSync('pkill', ['-9', '-f', scratch]);
    scratch && rmSync(scratch, { recursive: true, force: true, maxRetries: 10 });
  });

  it('shows the chats of the computer after sign in, with nothing scanned', async () => {
    expect(await connectByItself()).toEqual([]);

    expect((await phone!.listThreads()).map((thread) => thread.title)).toContain('Make the hero headline bigger');
  });

  it('serves the page to a browser of the account, with nothing clicked on the computer', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    const ticket = await attachHost(apiFor(OWNER), host.id);
    const entered = await fetch(ticket.url, { redirect: 'manual' });
    const cookie = entered.headers.get('set-cookie')!.split(';')[0];

    const page = await fetch(new URL('/', ticket.url), { headers: { cookie } });

    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<html');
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

  const editorOn = async (hostId: string, device?: string) => {
    const session = await openEditorSession(apiFor(OWNER), hostId, device);
    if (!session.ok) {
      throw new Error(`no editor session: ${session.failure}`);
    }
    const entered = await fetch(session.url, { redirect: 'manual' });
    const cookie = entered.headers.get('set-cookie')!.split(';')[0];
    const socketUrl = new URL(EDITOR_SOCKET_PATH, session.url).toString().replace(/^http/, 'ws');

    return {
      page: async () => (await fetch(new URL('/', session.url), { headers: { cookie } })).status,
      socket: () => {
        const socket = new WebSocket(socketUrl, { headers: { cookie, origin: new URL(session.url).origin } });
        const opened = new Promise((resolve, reject) => socket.once('open', resolve).once('error', reject));
        const closed = new Promise<string>((resolve) => socket.once('close', (_code, reason) => resolve(String(reason))));

        return { socket, opened, closed };
      }
    };
  };

  it('closes the editor of a phone removed on the computer and keeps it out, but not a browser', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    phone = await open(host.id);
    phone.close();
    const device = (await visitProof(store, host.id, Date.now()))!;
    const editor = await editorOn(host.id, device);
    expect(await editor.page()).toBe(200);
    const live = editor.socket();
    await live.opened;

    const book = await openBook(fileStorage(join(home, '.config/feega/phone-pairing.json')));
    book.revoke(device.split('.')[0]);

    expect(await live.closed).toBe('phone removed');
    expect(await editor.page()).not.toBe(200);
    expect(await (await editorOn(host.id, await visitProof(store, host.id, Date.now()))).page()).not.toBe(200);
    expect(await (await editorOn(host.id, 'nonsense')).page()).not.toBe(200);
    expect(await (await editorOn(host.id)).page()).toBe(200);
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

  const msUntilChats = async (hostId: string, expected = 'Make the hero headline bigger') => {
    const from = Date.now();
    let why = '';
    await until(async () => {
      phone?.close();
      phone = await open(hostId).catch((error) => ((why = String(error)), null));
      const threads = await phone?.listThreads().catch((error) => ((why = String(error)), []));

      return expected ? threads?.some((thread) => thread.title === expected) : phone !== null;
    }, WAIT_MS, 'the chats again').catch(async (error) => {
      const held = existsSync(join(home, '.feega/phone-link.lock')) ? readFileSync(join(home, '.feega/phone-link.lock'), 'utf8') : 'nobody';
      throw new Error(`${error.message}; last: ${why}; lease: ${held}; cli: ${cli?.pid}; hosts: ${JSON.stringify(await listHosts(apiFor(OWNER)))} for ${hostId}\nlog: ${cliLog.join('').slice(-3000)}`);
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

  const restarted = async (args: string[], expected?: string) => {
    phone?.close();
    const stopped = new Promise((resolve) => cli!.once('exit', resolve));
    cli!.kill('SIGKILL');
    await stopped;
    startComputer(...args);
    const [host] = await listHosts(apiFor(OWNER));
    await msUntilChats(host.id, expected);

    return host.id;
  };

  const siteOf = (dir: string) => {
    const marker = join(dir, 'site-started');
    mkdirSync(join(dir, 'node_modules'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', scripts: { dev: 'node dev.js' } }));
    writeFileSync(join(dir, 'dev.js'), "require('node:fs').writeFileSync('site-started', ''); setInterval(() => {}, 1000);");

    return () => existsSync(marker);
  };

  const says = (id: string, text: string) => until(async () => (await phone!.history(id)).some((item) => JSON.stringify(item).includes(text)), WAIT_MS, `"${text}" in the chat`).catch((error) => {
    throw new Error(`${error.message}\nlog: ${cliLog.join('')}`);
  });

  afterEach(() => others.filter((child) => child !== cli).forEach((child) => child.kill('SIGKILL')));

  it('is reachable from the home page alone, with the chats of closed projects and new ones in none', async () => {
    await restarted(['--wait-folder']);

    const id = await phone!.start('hello from the home page', { provider: 'opencode', project: NO_PROJECT });

    await says(id, 'hello from the home page');
    expect((await phone!.listThreads()).map((thread) => thread.title)).toContain('Make the hero headline bigger');
  }, 120_000);

  it('writes into a closed project from the home page without starting its site', async () => {
    const studio = join(scratch, 'studio');
    await restarted([studio], '');
    const made = await phone!.start('written on the computer', { provider: 'opencode' });
    await says(made, 'half of the answer');
    await sleep(2000);
    const started = siteOf(studio);
    await restarted(['--wait-folder'], '');
    let heard = '';
    cli!.stdout!.on('data', (chunk) => (heard += String(chunk)));
    cli!.stdin!.write(secretLine('desk-secret'));
    const closed = await until(async () => (await phone!.listThreads()).find((thread) => thread.id.endsWith(`:${made}`)), WAIT_MS, 'the chat of the closed project');

    void phone!.send(closed.id, 'written from the phone').catch(() => undefined);
    const key = await until(() => heard.split('\n').map((line) => reachIn(line.trim())).find((found) => found !== null), WAIT_MS, 'the desk to be asked');
    const engine = launch(studio, [studio], { FEEGA_SITE: 'later' });
    others.push(engine);
    let up = '';
    engine.stdout!.on('data', (chunk) => (up += String(chunk)));
    engine.stdin!.write(secretLine('engine-secret'));
    const url = await until(() => /editor (?:up|ready) on (http\S+)/.exec(up)?.[1], WAIT_MS, 'the chat engine');
    const answer = () => void cli!.stdin!.write(reachedLine({ key, url, secret: 'engine-secret' }));
    cli!.stdout!.on('data', (chunk) => reachIn(String(chunk).trim()) !== null && answer());
    answer();

    const saved = join(studio, `.feega/chats/${made}.jsonl`);
    await until(() => existsSync(saved) && readFileSync(saved, 'utf8').includes('written from the phone'), WAIT_MS, 'the message in the closed project').catch((error) => {
      throw new Error(`${error.message}\nlog: ${cliLog.join('').slice(-3000)}`);
    });
    await sleep(2000);
    expect(started()).toBe(false);
  }, 120_000);

  it('stays reachable while the home page turns into a project', async () => {
    await restarted(['--wait-folder'], '');
    const [host] = await listHosts(apiFor(OWNER));
    let heard = '';
    cli!.stdout!.on('data', (chunk) => (heard += String(chunk)));
    phone!.close();

    cli!.stdin!.write(folderLine({ dir: join(scratch, 'site'), path: join(scratch, 'bin') + ':/usr/bin:/bin' }));
    await until(() => heard.includes('feega: editing') && heard.includes('feega host: connected'), WAIT_MS, 'the project to hold the link');
    const ms = await msUntilChats(host.id, '');

    expect(ms).toBeLessThan(BACK_WITHIN_MS);
    expect(await until(async () => (await phone!.listThreads()).length, WAIT_MS, 'the chats')).toBeGreaterThan(0);
  }, 120_000);

  const answeringWithNoProject = async (folder: string | null) => {
    await restarted(['--wait-folder'], '');
    rmSync(join(scratch, 'finish'), { force: true });
    let heard = '';
    cli!.stdout!.on('data', (chunk) => (heard += String(chunk)));
    cli!.stdin!.write(secretLine('desk-secret'));
    const id = await phone!.start('a long question', { provider: 'opencode', project: NO_PROJECT });
    await says(id, 'half of the answer');
    let dropped = false;
    phone!.closed(() => (dropped = true));

    folder && cli!.stdin!.write(folderLine({ dir: folder, path: join(scratch, 'bin') + ':/usr/bin:/bin' }));
    await sleep(8000);

    return { id, heard: () => heard, dropped: () => dropped };
  };

  const chatOf = async (id: string) => (await phone!.listThreads()).find((thread) => thread.id.endsWith(id));

  it('keeps answering a chat with no project when the home page turns into a project', async () => {
    const chat = await answeringWithNoProject(join(scratch, 'site'));
    const second = launch(join(scratch, 'site'), ['--wait-folder']);
    others.push(second);
    await sleep(4000);

    expect(chat.heard()).toContain('feega: editing');
    expect(chat.dropped()).toBe(false);
    expect(await chatOf(chat.id)).toMatchObject({ running: true });
    expect(JSON.stringify(await phone!.history(chat.id))).not.toContain('interrupted');
    writeFileSync(join(scratch, 'finish'), '');
    await says(chat.id, 'and the rest of it');
    await until(() => chat.dropped(), WAIT_MS, 'the link to move to the project');
    second.kill('SIGKILL');
    const [host] = await listHosts(apiFor(OWNER));
    await msUntilChats(host.id, '');
    await until(() => chatOf(chat.id), WAIT_MS, 'the finished chat from the project');
  }, 120_000);

  it('writes into the new project from the home page while a chat with no project answers', async () => {
    const site = join(scratch, 'site');
    await restarted([site], '');
    const made = await phone!.start('written in the project', { provider: 'opencode' });
    await says(made, 'half of the answer');
    const recents = join(scratch, 'recents.json');
    const before = readFileSync(recents, 'utf8');
    writeFileSync(recents, JSON.stringify({ recents: [site, join(scratch, 'studio')] }));
    const from = cliLog.length;

    const chat = await answeringWithNoProject(site);
    const url = /editor up on (http\S+)/.exec(cliLog.slice(from).join(''))![1];
    const key = dirKey(site)!;
    cli!.stdout!.on('data', (chunk) => String(chunk).split('\n').some((line) => reachIn(line.trim()) === key) && cli!.stdin!.write(reachedLine({ key, url, secret: 'desk-secret' })));
    const theirs = await until(() => chatOf(made), WAIT_MS, 'the chat of the new project');
    void phone!.send(theirs.id, 'sent while answering').catch(() => undefined);

    const saved = join(site, `.feega/chats/${made}.jsonl`);
    await until(() => readFileSync(saved, 'utf8').includes('sent while answering'), WAIT_MS, 'the message in the new project');
    writeFileSync(join(scratch, 'finish'), '');
    await says(chat.id, 'and the rest of it');
    writeFileSync(recents, before);
  }, 120_000);

  it('waits for the answer before the home page opens the folder it answers in', async () => {
    const chat = await answeringWithNoProject(join(home, 'Feega'));

    expect(chat.heard()).not.toContain('feega: editing');
    expect(chat.dropped()).toBe(false);
    writeFileSync(join(scratch, 'finish'), '');
    await says(chat.id, 'and the rest of it');
    await until(() => chat.heard().includes('feega: editing'), WAIT_MS, 'the folder to open');
  }, 120_000);

  it('runs one engine at a time for the chats with no project', async () => {
    const chat = await answeringWithNoProject(null);
    const free = join(home, 'Feega');
    const window = launch(free, [free]);
    others.push(window);
    let up = '';
    window.stdout!.on('data', (chunk) => (up += String(chunk)));
    await sleep(6000);

    expect(up).not.toContain('editor ready');
    writeFileSync(join(scratch, 'finish'), '');
    await says(chat.id, 'and the rest of it');
    await until(() => up.includes('editor ready'), WAIT_MS, 'the window on the folder');
    window.kill('SIGKILL');
  }, 120_000);

  it('starts the site of a project only when a signed-in phone opens its page, with nothing clicked on the computer', async () => {
    await restarted([join(scratch, 'site')], '');
    const studio = join(scratch, 'studio');
    rmSync(join(studio, 'site-started'), { force: true });
    const started = siteOf(studio);
    const engine = launch(studio, [studio], { FEEGA_SITE: 'later' });
    others.push(engine);
    let up = '';
    engine.stdout!.on('data', (chunk) => (up += String(chunk)));
    engine.stdin!.write(secretLine('engine-secret'));
    const url = await until(() => /editor (?:up|ready) on (http\S+)/.exec(up)?.[1], WAIT_MS, 'the chat engine');
    const key = dirKey(studio)!;
    cli!.stdout!.on('data', (chunk) => String(chunk).split('\n').some((line) => reachIn(line.trim()) === key) && cli!.stdin!.write(reachedLine({ key, url, secret: 'engine-secret' })));
    cli!.stdin!.write(secretLine('desk-secret'));

    const [host] = await listHosts(apiFor(OWNER));
    const ticket = await attachHost(apiFor(OWNER), host.id);
    const target = await relayLinkOf(ticket.url, webFetch);
    const page = await openSocket({ ...target, url: `${target.url}${target.url.includes('?') ? '&' : '?'}project=${key}` });
    await sleep(3000);
    expect(started()).toBe(false);

    page.send({ kind: 'ready' });

    await until(started, WAIT_MS, 'the site of the project whose page was opened');
    page.close();
  }, 120_000);

  it('links while the site of the open project never starts', async () => {
    const slow = join(scratch, 'slow');
    mkdirSync(slow, { recursive: true });
    const started = siteOf(slow);

    await restarted([slow], '');
    await until(started, WAIT_MS, 'the site to be tried');

    expect(await until(async () => (await phone!.listThreads()).length, WAIT_MS, 'the chats')).toBeGreaterThan(0);
  }, 120_000);

  it('is taken over within seconds when the process that holds the link closes', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    const second = launch(join(scratch, 'site'), [join(scratch, 'site')]);
    others.push(second);
    await sleep(3000);

    cli!.kill('SIGKILL');
    const ms = await msUntilChats(host.id, '');

    expect(ms).toBeLessThan(12_000);
    cli = second;
  }, 120_000);

  it('shows an open chat again by itself when the computer dies in the middle of an answer', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    const id = await phone!.start('a long question', { provider: 'opencode' });
    await says(id, 'half of the answer');
    await sleep(2000);
    let cut = 0;
    const back = new Promise<void>((resolve, reject) => {
      phone!.closed(() => {
        const keeper = new Keeper({
          attempt: async () => {
            phone = await open(host.id);
            await phone.history(id);
          },
          sleep: async (ms) => void (await sleep(ms)),
          onState: () => undefined,
          stopped: () => Date.now() - cut > WAIT_MS
        });
        void keeper.run().then(resolve, reject);
      });
    });

    cut = Date.now();
    const stopped = new Promise((resolve) => cli!.once('exit', resolve));
    cli!.kill('SIGKILL');
    await stopped;
    startComputer();
    await back;

    expect(Date.now() - cut).toBeLessThan(15_000);
    await says(id, 'a long question');
    await says(id, 'half of the answer');
    writeFileSync(join(scratch, 'finish'), '');
    await says(id, 'and the rest of it');
    await until(async () => (await phone!.listThreads()).find((thread) => thread.id === id)?.running === false, WAIT_MS, 'the answer to end');
  }, 120_000);

  it('closes the link when the computer signs out', async () => {
    const [host] = await listHosts(apiFor(OWNER));
    rmSync(join(home, '.config/feega/session.json'));
    await sleep(8000);

    await expect(open(host.id)).rejects.toThrow();
  }, 60_000);
});
