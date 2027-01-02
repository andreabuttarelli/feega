process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

import { fakeDb, type FakeDb } from '../../src/lib/server/cloud/testing/fake-db';
import { Admission, admit } from '../../src/lib/server/cloud/host-access';
import { attachTo } from '../../src/lib/server/cloud/host-attach';
import { issueHostToken, Link } from '../../src/lib/server/cloud/host-link';
import { checkOwner, Owner } from '../../src/lib/server/cloud/host-owner';
import { hostFor, memberOf } from '../../src/lib/server/cloud/host-registry';
import { listMachines } from '../../src/lib/server/cloud/machines';
import { confirmPairing, Pairing, startPairing } from '../../src/lib/server/cloud/host-pairing';
import { PROOF_HEADER } from '../../packages/share-protocol/src/host-proof';
import { httpAccountComputers } from '../../desktop/src/main/account-computers';
import { hostFiles } from '../../npx/src/host/files';
import { dirKey } from '../../inspect/src/host/chats/all-chats';
import { LinkFailure, openComputerLine, startChatOn, type ComputerLine, type LinkDeps, type Started } from '../../inspect/src/host/peer/computer-link';
import { reachedLine, reachIn, secretLine } from '../../inspect/src/host/peer/desk-lines';
import { BOOT_MS, LOOPBACK, SECRET, bootRelay, freePort, sleep, type Relay } from './rig';

const ORG = 'org-1';
const OWNER = 'ada';
const TEAMMATE = 'bob';
const OWNER_SECRET = 'owner-only-e2e-secret';
const PEER_SECRET = 'peer-e2e-secret';
const LINK_MS = 90_000;
const CLI = join(__dirname, '../../npx/dist/cli.cjs');
const FAKE_AGENT = join(__dirname, '../../inspect/src/host/ai/fake-acp-agent.mjs');

const until = async <T>(read: () => T | undefined | false | Promise<T | undefined | false>, ms: number, what: () => string): Promise<T> => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) {
      return value;
    }
    await sleep(200);
  }
  throw new Error(`timed out waiting for ${what()}`);
};

const jwtOf = (userId: string) => `jwt-${userId}`;

describe('a chat started from one computer on another of the same account', () => {
  let relay: Relay;
  let web: Server;
  let webUrl = '';
  let db: FakeDb;
  let scratch = '';
  let laptopId = '';
  let studioId = '';
  let shop = '';
  let blog = '';
  let blogPort = 0;
  const running: ChildProcessWithoutNullStreams[] = [];
  const log: string[] = [];

  async function route(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const user = (request.headers.get('authorization') ?? '').replace('Bearer jwt-', '');
    const asHost = url.pathname.match(/^\/api\/v1\/hosts\/([a-z0-9]+)\/(token|owner|attach)$/);
    const proof = request.headers.get(PROOF_HEADER) ?? '';
    if (asHost?.[2] === 'token') {
      const issued = await issueHostToken(db, { id: asHost[1], proof }, new Date());

      return issued.link === Link.Token ? Response.json({ token: issued.token, origin: issued.origin, expiresIn: issued.expiresIn }) : Response.json({}, { status: 403 });
    }
    if (asHost?.[2] === 'owner') {
      const body = (await request.json().catch(() => ({}))) as { grant?: string; userId?: string };
      const asked = await checkOwner(db, { id: asHost[1], proof, grant: body.grant, userId: body.userId }, new Date());

      return asked.owner === Owner.Yes ? Response.json({ userId: asked.userId, grantId: asked.grantId }) : Response.json({ error: 'not_the_owner' }, { status: 403 });
    }
    const member = db.tables.orgs_members.find((row) => row.user_id === user);
    if (!member) {
      return new Response('{}', { status: 401 });
    }
    const orgRole = member.role as never;
    if (url.pathname === '/api/v1/hosts') {
      return Response.json({ machines: await listMachines(db, { orgId: ORG, userId: user, orgRole }, new Date()) });
    }
    if (asHost?.[2] === 'attach') {
      const host = await hostFor(db, asHost[1], ORG);
      const verdict = host && admit({ host, userId: user, orgRole, member: await memberOf(db, host.id, user) });
      if (!host || !verdict || verdict.admission !== Admission.Admitted) {
        return Response.json({ error: 'not_admitted' }, { status: 403 });
      }
      const attached = await attachTo(db, host, user, verdict.role);

      return Response.json({ url: attached!.url, hostKey: attached!.hostKey, ownerGrant: attached!.ownerGrant });
    }

    return new Response('{}', { status: 404 });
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

  const pair = async (home: string, name: string) => {
    const keys = await hostFiles(home).key();
    const started = await startPairing(db, { orgId: ORG, userId: OWNER, name, publicKey: keys.publicKey, platform: 'darwin', version: '0.0.0' }, new Date());
    if (started.pairing !== Pairing.Started) {
      throw new Error('pairing did not start');
    }
    await confirmPairing(db, { orgId: ORG, userId: OWNER, code: started.code, remote: true }, new Date());

    return started.id;
  };

  const editorOn = (home: string, project: string, port: number) => {
    const child = spawn('node', [CLI, project, '--no-open', '--port', String(port)], {
      cwd: project,
      env: { HOME: home, PATH: `${join(scratch, 'bin')}:/usr/bin:/bin`, TMPDIR: tmpdir(), FEEGA_WEB_URL: webUrl, FEEGA_RELAY_URL: `ws://${LOOPBACK}:${relay.port}/host`, FEEGA_STOP_ON_STDIN_END: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' }
    });
    running.push(child);
    child.stderr.on('data', (chunk) => log.push(String(chunk)));
    child.stdin.write(secretLine(PEER_SECRET));

    return child;
  };

  const studioOn = (home: string) => {
    const child = editorOn(home, shop, 0);
    let buffer = '';
    child.stdout.on('data', (chunk) => {
      log.push(String(chunk));
      const lines = `${buffer}${String(chunk)}`.split('\n');
      buffer = lines.pop() ?? '';
      lines.forEach((line) => {
        const key = reachIn(line);
        key && child.stdin.write(reachedLine({ key, url: key === dirKey(blog) ? `http://127.0.0.1:${blogPort}/` : null, secret: PEER_SECRET }));
      });
    });
  };

  const from = (user: string): LinkDeps => ({ base: webUrl, token: async () => jwtOf(user), name: 'Laptop', keys: join(scratch, `${user}-links.json`) });

  const chatsThere = async (line: ComputerLine) => {
    const listed = line.next((message) => message.kind === 'ai-chats');
    line.say({ kind: 'ai-list' });

    return ((await listed).chats as { id: string }[]).map((row) => row.id);
  };

  const onLine = async <T>(project: string | null, work: (line: ComputerLine) => Promise<T>): Promise<T> => {
    const line = await openComputerLine(studioId, project, from(OWNER));
    try {
      return await work(line);
    } finally {
      line.close();
    }
  };

  const seenThere = (project: string | null, chat: string) =>
    onLine(project, async (line) => {
      const listed = (await chatsThere(line)).includes(chat);
      const opened = line.next((message) => message.kind === 'ai-chat' && message.chat === chat);
      line.say({ kind: 'ai-open', chat });

      return { listed, ...(await opened) } as { listed: boolean; agent?: string; items?: unknown[] };
    });

  const saidThere = (project: string | null, chat: string, text: string) =>
    until(async () => {
      const there = await seenThere(project, chat);
      return JSON.stringify(there.items).includes(text) && there;
    }, 30_000, () => `"${text}" in that chat\n${log.join('')}`);

  const startedChat = (started: Started): string => {
    if (!started.ok) {
      throw new Error(`not started: ${started.failure}\n${log.join('')}`);
    }

    return started.address.chat;
  };

  beforeAll(async () => {
    if (!existsSync(CLI)) {
      throw new Error('npx/dist is not built: run npm run build in npx/');
    }
    relay = await bootRelay();
    web = createServer((incoming, outgoing) => void serve(incoming, outgoing));
    await new Promise<void>((resolve) => web.listen(0, LOOPBACK, resolve));
    webUrl = `http://${LOOPBACK}:${(web.address() as AddressInfo).port}`;
    mocks.env.RELAY_SIGNING_SECRET = SECRET;
    mocks.env.OWNER_GRANT_SECRET = OWNER_SECRET;
    mocks.env.RELAY_HTTP_URL = `http://${LOOPBACK}:${relay.port}`;
    mocks.env.SESSION_ORIGIN_TEMPLATE = `http://{sid}.localhost:${relay.port}`;

    scratch = realpathSync(mkdtempSync(join(tmpdir(), 'feega-two-e2e-')));
    const home = join(scratch, 'studio-home');
    shop = join(scratch, 'shop');
    blog = join(scratch, 'blog');
    [home, shop, blog, join(scratch, 'bin'), join(scratch, 'laptop-home'), join(home, '.config', 'feega')].forEach((dir) => mkdirSync(dir, { recursive: true }));
    [shop, blog].forEach((dir) => writeFileSync(join(dir, 'index.html'), '<!doctype html><title>e2e</title><h1>hello</h1>'));
    symlinkSync(process.execPath, join(scratch, 'bin', 'node'));
    writeFileSync(join(scratch, 'bin', 'opencode'), `#!/bin/sh\nexec "${process.execPath}" "${FAKE_AGENT}" "${scratch}"\n`);
    chmodSync(join(scratch, 'bin', 'opencode'), 0o755);

    db = fakeDb({
      orgs_members: [
        { org_id: ORG, user_id: OWNER, role: 'owner' },
        { org_id: ORG, user_id: TEAMMATE, role: 'developer' }
      ],
      profiles: [
        { id: OWNER, name: 'Ada', email: 'ada@x.test' },
        { id: TEAMMATE, name: 'Bob', email: 'bob@x.test' }
      ],
      hosts: [],
      host_members: []
    });

    laptopId = await pair(join(scratch, 'laptop-home'), 'Laptop');
    studioId = await pair(home, 'Studio Mac');
    await hostFiles(home).write({ id: studioId, name: 'Studio Mac', web: webUrl, relay: `ws://${LOOPBACK}:${relay.port}/host`, roots: [shop], caps: { agents: true, terminal: false } });
    writeFileSync(join(home, '.config', 'feega', 'session.json'), JSON.stringify({ access_token: jwtOf(OWNER), refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 86_400, user: { id: OWNER, email: 'ada@x.test' } }));

    blogPort = await freePort();
    studioOn(home);
    const online = async () => (await httpAccountComputers({ base: webUrl, token: async () => jwtOf(OWNER), ownId: async () => laptopId })())?.find((one) => one.id === studioId && one.online);
    await until(online, LINK_MS, () => `the other computer to link\n${log.join('')}`);
    editorOn(home, blog, blogPort).stdout.on('data', (chunk) => log.push(String(chunk)));
    await until(() => fetch(`http://127.0.0.1:${blogPort}/`).then((reply) => reply.ok, () => false), LINK_MS, () => 'the second project');
    await sleep(1000);
  }, BOOT_MS + LINK_MS * 2);

  afterAll(async () => {
    running.forEach((child) => child.kill('SIGTERM'));
    await sleep(1000);
    scratch && spawnSync('pkill', ['-f', scratch]);
    relay?.stop();
    web?.close();
    web?.closeAllConnections();
    scratch && rmSync(scratch, { recursive: true, force: true, maxRetries: 5 });
  });

  it('lists the other computer, and not the one asking', async () => {
    const listed = await httpAccountComputers({ base: webUrl, token: async () => jwtOf(OWNER), ownId: async () => laptopId })();

    expect(listed?.map((one) => one.name)).toEqual(['Studio Mac']);
  });

  it('starts in the project open there, with an agent of that computer', async () => {
    const chat = startedChat(await startChatOn({ computer: studioId, project: dirKey(shop), text: 'make the title bigger', images: [], agent: 'claude' }, from(OWNER)));

    const there = await saidThere(dirKey(shop), chat, 'make the title bigger');

    expect(there).toMatchObject({ listed: true, agent: 'opencode' });
  });

  it('starts with no project', async () => {
    const chat = startedChat(await startChatOn({ computer: studioId, project: null, text: 'just talking', images: [], agent: 'claude' }, from(OWNER)));

    await saidThere(null, chat, 'just talking');
  });

  it('starts in another project of that computer', async () => {
    const chat = startedChat(await startChatOn({ computer: studioId, project: dirKey(blog), text: 'write a post', images: [], agent: 'claude' }, from(OWNER)));

    await saidThere(dirKey(blog), chat, 'write a post');

    await until(() => existsSync(join(blog, 'a')), 30_000, () => 'the file the agent wrote in that project');
    expect(await onLine(dirKey(shop), chatsThere)).not.toContain(chat);
  });

  it('refuses a project that computer does not have', async () => {
    const started = await startChatOn({ computer: studioId, project: '0123456789abcdef', text: 'hello', images: [], agent: 'claude' }, { ...from(OWNER), waitMs: 8000 });

    expect(started).toEqual({ ok: false, failure: LinkFailure.Unreachable });
  });

  it('refuses a colleague', async () => {
    const started = await startChatOn({ computer: studioId, project: dirKey(shop), text: 'mine now', images: [], agent: 'claude' }, from(TEAMMATE));

    expect(started).toEqual({ ok: false, failure: LinkFailure.Refused });
  });
});
