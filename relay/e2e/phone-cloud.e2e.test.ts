import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { newSid } from '../../packages/share-protocol/src/sid';
import { Audience } from '../../packages/share-protocol/src/token';
import { editorServer, type EditorServer } from '../../inspect/src/host/editor-server';
import { memoryAccountStore } from '../../inspect/src/host/account';
import { memoryOnboardingStore } from '../../inspect/src/host/onboarding';
import type { Platform } from '../../inspect/src/host/platform';
import { inspectSession } from '../../inspect/src/host/session';
import { openAcpAgent } from '../../inspect/src/host/ai/acp-session';
import { cloudShare } from '../../inspect/src/host/share/share-port-factory';
import { Place } from '../../inspect/src/host/share/standing';
import { SOCKET_PATH, ShareState, ToHost, ToView, type HostMessage, type ViewMessage } from '../../inspect/src/messages';
import { cloudTarget } from '../../mobile/src/cloud/enter';
import { Result } from '../../mobile/src/cloud/open';
import { wakeOf } from '../../mobile/src/cloud/wake';
import { ConnectionKind, connect, type ConnectPorts } from '../../mobile/src/transport/connect';
import type { HostTransport } from '../../mobile/src/transport/host';
import { Outbox } from '../../mobile/src/transport/outbox';
import type { Api } from '../../mobile/src/transport/relay';
import { openSocket } from '../../mobile/src/transport/socket-link';
import { EventKind, ItemKind, type ThreadEvent } from '../../mobile/src/transport/types';
import { BOOT_MS, HOUR_S, LOOPBACK, TICKET_TTL_S, bootRelay, get, hostTicket, sleep, token, until, type Relay, type Visitor } from './rig';

const FIXTURE = join(__dirname, '../../inspect/src/host/impact-fixtures/react');
const FAKE = fileURLToPath(new URL('../../inspect/src/host/ai/fake-acp-agent.mjs', import.meta.url));
const PROJECT = 'p1';

const send = (visitor: Visitor, message: HostMessage) => visitor.socket.send(JSON.stringify(message));
const heard = (visitor: Visitor): ViewMessage[] => visitor.inbox.map((text) => JSON.parse(text) as ViewMessage);

const memory = () => {
  const store = { text: null as string | null, load: async () => store.text, save: async (text: string) => void (store.text = text) };

  return store;
};

const AI_CHATS = 'feegaInspect.aiChats';
const MOVED = { id: 'moved', agent: 'feega', slug: null, role: null, title: 'moved', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, handoff: 'claude', items: [{ kind: 'user', text: 'make it bigger' }, { kind: 'agent', text: 'done' }] };

describe('the phone and a stand-in Cloud project through the real relay', () => {
  let relay: Relay;
  let editor: EditorServer;
  let panel: Visitor;
  let machineOn = false;
  let ids = 0;
  const sid = newSid();
  const realSocket = globalThis.WebSocket;
  const links: HostTransport[] = [];

  const api = (): Api => ({
    base: 'https://oh.test',
    token: 't',
    send: async (url, init) => {
      const at = new URL(url);
      const answer = (status: number, body: unknown, headers: Record<string, string> = {}) => ({ ok: status < 300, status, headers: new Headers(headers), json: async () => body });
      if (at.pathname === '/api/cloud/sandbox/status') {
        return answer(200, machineOn ? { state: 'running', sid } : { state: 'stopped', sid: null });
      }

      if (at.pathname === '/api/v1/mobile/chat') {
        return answer(200, { url: `https://${sid}.localhost:${relay.port}/__feega/auth?token=${await token(sid, 'editor', 'ada', `Ada ${++ids}`, Audience.Auth)}` });
      }

      const reply = await get(relay, sid, `${at.pathname}${at.search}`, init.headers);

      return answer(reply.status, {}, { 'set-cookie': String(reply.headers['set-cookie']?.[0] ?? '') });
    }
  });

  const enter = async (outbox: Outbox): Promise<HostTransport> => {
    const ports = { project: () => cloudTarget(api(), PROJECT), open: openSocket } as unknown as ConnectPorts;
    const link = await connect({ kind: ConnectionKind.Project, projectId: PROJECT, name: 'Landing' }, ports, outbox);
    links.push(link);

    return link;
  };

  const newOutbox = (store = memory()) => Outbox.open(store, () => `c${++ids}`);

  const said = async (transport: HostTransport, chat: string) => (await transport.history(chat)).flatMap((item) => (item.kind === ItemKind.User ? [item.text] : []));

  const replied = async (transport: HostTransport, chat: string, text: string) => {
    for (let at = 0; at < 100; at++) {
      const items = await transport.history(chat);
      if (items.some((item) => item.kind === ItemKind.Agent && item.text.includes(text))) {
        return true;
      }

      await sleep(100);
    }

    return false;
  };

  beforeAll(async () => {
    relay = await bootRelay();
    globalThis.WebSocket = class extends WebSocket {
      constructor(url: string, _protocols: null, options?: { headers?: Record<string, string> }) {
        const at = new URL(url);
        super(`ws://${LOOPBACK}:${at.port}${at.pathname}`, { headers: { ...options?.headers, host: at.host } });
      }
    } as never;

    const account = memoryAccountStore();
    await account.write({ access_token: 't', refresh_token: 't', expires_at: Math.floor(Date.now() / 1000) + HOUR_S, user: { id: 'ada', email: 'ada@local.test' } });
    const root = mkdtempSync(join(tmpdir(), 'feega-phone-cloud-e2e-'));
    cpSync(FIXTURE, root, { recursive: true });
    editor = await editorServer(root, 0, undefined, null, undefined, undefined, Place.CloudMachine);
    const cloud = {
      startSession: async () => ({ id: sid, url: `http://${sid}.localhost:${relay.port}`, hostToken: await token(sid, 'host', 'host-1', 'Host'), expiresAt: new Date(Date.now() + HOUR_S * 1000).toISOString() }),
      hostTicket: async () => ({ ticket: await hostTicket(sid), expiresIn: TICKET_TTL_S }),
      closeSession: async () => ({ snapshotUploadUrl: '' }),
      setMember: async () => undefined,
      heartbeat: async () => ({ ok: true }),
      profileName: async () => 'Host'
    };
    const { share } = cloudShare({ api: cloud as never, relayUrl: `ws://${LOOPBACK}:${relay.port}/host`, send: fetch, editorUrl: async () => editor.url, place: Place.CloudMachine });
    const platform = {
      version: '1',
      launcher: '/ext/dist/launcher',
      send: editor.transport.send,
      receive: editor.transport.receive,
      settings: () => ({}),
      store: async () => undefined,
      log: () => undefined,
      confirm: async () => true,
      account,
      teams: new Proxy({ gatewayUrl: 'http://127.0.0.1:9', teamUrl: 'http://127.0.0.1:9/app/team', credits: async () => ({ enabled: true }), teams: async () => [] } as Record<string, unknown>, { get: (held, key: string) => held[key] }),
      stored: (key: string) => (key === AI_CHATS ? [MOVED] : undefined),
      onboarding: memoryOnboardingStore(),
      chatImagesDir: join(root, '.images'),
      awakeHolder: { hold: () => () => undefined },
      watchFiles: () => ({ dispose: () => undefined }),
      ai: {
        env: () => ({ path: ['/bin'], home: '/home/none', exists: (path: string) => path === '/bin/claude', appName: '', extensions: [], onlyFeega: true }),
        open: (_launch: unknown, deps: never) => openAcpAgent({ command: process.execPath, args: [FAKE, 'load'] }, deps),
        adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [] }) },
        home: mkdtempSync(join(tmpdir(), 'feega-phone-cloud-home-'))
      },
      share
    } as unknown as Platform;
    inspectSession(platform, root);

    const port = new URL(editor.url).port;
    const socket = new WebSocket(`ws://${LOOPBACK}:${port}${SOCKET_PATH}`, { headers: { origin: `http://${LOOPBACK}:${port}` } });
    panel = { socket, inbox: [] };
    socket.on('message', (data) => panel.inbox.push(String(data)));
    await new Promise<void>((resolve) => socket.on('open', () => resolve()));
    send(panel, { kind: ToHost.ShareStart, name: 'Landing' });
    await until(() => heard(panel).find((m) => m.kind === ToView.Share && m.state === ShareState.Live));
  }, BOOT_MS * 2);

  afterAll(async () => {
    links.forEach((link) => link.close());
    globalThis.WebSocket = realSocket;
    panel?.socket.close();
    await editor?.close?.();
    relay?.stop();
  });

  it('enters nothing while the project is off', async () => {
    await expect(enter(await newOutbox())).rejects.toThrow();
  });

  it('sends, waits for the start, and streams the reply, once', async () => {
    const outbox = await newOutbox();
    const events: ThreadEvent[] = [];
    let transport!: HostTransport;
    let starts = 0;
    let chat = '';
    const wake = wakeOf({
      store: memory(),
      open: async () => (starts++, (machineOn = true), { result: Result.Ready, sid }),
      enter: async () => void (transport = await enter(outbox)),
      deliver: async (_project, one) => {
        chat = await transport.start(one.text, { provider: 'claude' }, { context: null, files: [], mid: one.mid });
        transport.watch(chat, (event) => events.push(event));

        return chat;
      }
    });

    await wake.send(PROJECT, { mid: 'm1', text: 'echo first', chat: null, at: 1 });

    expect(await replied(transport, chat, 'echo first')).toBe(true);
    expect(await said(transport, chat)).toEqual(['echo first']);
    expect(starts).toBe(1);
    expect((await transport.listThreads()).map((thread) => thread.id)).toContain(chat);

    await transport.send(chat, 'echo second', { context: null, files: [], mid: 'm2' });
    await transport.send(chat, 'echo second', { context: null, files: [], mid: 'm2' });
    expect(await replied(transport, chat, 'echo second')).toBe(true);
    expect((await said(transport, chat)).filter((text) => text === 'echo second')).toHaveLength(1);
    expect(events.some((event) => event.kind !== EventKind.Failed)).toBe(true);
  });

  it('keeps a message across a dropped link and an app reload, and delivers it once', async () => {
    machineOn = true;
    const store = memory();
    const first = await enter(await newOutbox(store));
    const chat = await first.start('echo start', { provider: 'claude' }, { context: null, files: [], mid: 'm3' });
    expect(await replied(first, chat, 'echo start')).toBe(true);
    await sleep(300);

    first.close();
    await first.send(chat, 'echo after drop', { context: null, files: [], mid: 'm4' });
    expect(store.text).toContain('echo after drop');

    const second = await enter(await newOutbox(store));

    expect(await replied(second, chat, 'echo after drop')).toBe(true);
    expect((await said(second, chat)).filter((text) => text === 'echo after drop')).toHaveLength(1);
  });

  it('gets a reply in a chat that was already in the project', async () => {
    machineOn = true;
    const transport = await enter(await newOutbox());
    await transport.send('moved', 'echo from the phone', { context: null, files: [], mid: 'm9' });

    expect(await replied(transport, 'moved', 'from the phone')).toBe(true);
  });
});
