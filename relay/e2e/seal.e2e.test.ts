process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import type { Server } from 'node:http';
import WebSocket, { WebSocketServer } from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hostKeyPair, type HostKeyPair } from '../../packages/share-protocol/src/host-proof';
import { clientFinish, clientStart } from '../../packages/share-protocol/src/seal';
import { sealedSocket } from '../../packages/share-protocol/src/sealed-socket';
import { openSocket } from '../../mobile/src/transport/socket-link';
import { SealState, sealedClient } from '../../packages/share-protocol/src/seal-client';
import { newSid } from '../../packages/share-protocol/src/sid';
import { shareClient, type ShareClient } from '../../inspect/src/host/share/client';
import { SOCKET_PATH, ToHost, ToView } from '../../inspect/src/messages';
import { BOOT_MS, EDITOR_ECHO, LOOPBACK, WAIT_MS, bootRelay, cookieOf, listening, localApp, localEditor, openVisitor, sleep, token, until, type Relay } from './rig';

const MARKER = 'SECRET-MARKER-42';
const QUIET_MS = 400;
const SETTLE_MS = 200;

async function tap(relayPort: number) {
  const seen: string[] = [];
  const server = new WebSocketServer({ port: 0, host: LOOPBACK });
  await new Promise<void>((resolve) => server.on('listening', resolve));

  server.on('connection', (down, request) => {
    const up = new WebSocket(`ws://${LOOPBACK}:${relayPort}${request.url}`, { headers: { authorization: String(request.headers.authorization ?? '') } });
    const waiting: [WebSocket.RawData, boolean][] = [];
    const record = (data: WebSocket.RawData) => void seen.push(Buffer.from(data as Buffer).toString('latin1'));

    down.on('message', (data, isBinary) => (record(data), up.readyState === WebSocket.OPEN ? up.send(data, { binary: isBinary }) : waiting.push([data, isBinary])));
    up.on('open', () => waiting.splice(0).forEach(([data, isBinary]) => up.send(data, { binary: isBinary })));
    up.on('message', (data, isBinary) => (record(data), down.send(data, { binary: isBinary })));
    up.on('close', (code) => down.close(code >= 1000 && code <= 4999 && code !== 1005 ? code : 1000));
    down.on('close', () => up.close());
    up.on('error', () => down.terminate());
    down.on('error', () => up.terminate());
  });

  return { seen, port: (server.address() as { port: number }).port, close: () => server.close() };
}

describe('the relay never sees the editor conversation of a sealed host', () => {
  let relay: Relay;
  let app: Server;
  let editor: Server;
  let identity: HostKeyPair;
  let editorPort: number;
  let appPort: number;
  const hosts: ShareClient[] = [];
  const taps: Awaited<ReturnType<typeof tap>>[] = [];

  beforeAll(async () => {
    relay = await bootRelay();
    app = localApp();
    editor = localEditor();
    [appPort, editorPort] = await Promise.all([listening(app), listening(editor)]);
    identity = await hostKeyPair();
  }, BOOT_MS + WAIT_MS);

  afterAll(() => {
    hosts.forEach((host) => host.close());
    taps.forEach((one) => one.close());
    relay?.stop();
    app?.close();
    editor?.close();
  });

  async function connect(sid: string, sealed: boolean, allowPlain = false) {
    const through = await tap(relay.port);
    taps.push(through);
    const host = shareClient({
      relayUrl: `ws://${LOOPBACK}:${through.port}/host`,
      hostToken: await token(sid, 'host', 'host-1', 'Host'),
      editorUrl: `http://${LOOPBACK}:${editorPort}`,
      appUrl: `http://${LOOPBACK}:${appPort}`,
      visitorOrigin: `http://${sid}.localhost:${relay.port}`,
      ...(sealed && { seal: { identity, hostId: sid, ...(allowPlain && { allowPlain: true as const }) } })
    });
    hosts.push(host);
    await host.ready;
    await sleep(SETTLE_MS);

    return through;
  }

  it('carries the marker as plain text when the host does not seal, so the tap can see what the relay sees', async () => {
    const sid = newSid();
    const through = await connect(sid, false);
    const visitor = await openVisitor(relay, sid, SOCKET_PATH, await cookieOf(sid, 'editor', 'ada', 'Ada'));

    visitor.socket.send(JSON.stringify({ kind: ToHost.Edit, ask: { at: MARKER } }));
    await until(() => visitor.inbox[0]);

    expect(through.seen.join('\n')).toContain(MARKER);
    visitor.socket.terminate();
  });

  it('shows the relay only ciphertext, in both directions, while the host and the client read everything', async () => {
    const sid = newSid();
    const through = await connect(sid, true);
    const visitor = await openVisitor(relay, sid, SOCKET_PATH, await cookieOf(sid, 'editor', 'ada', 'Ada'));
    const sent: string[] = [];
    const plain: string[] = [];
    const client = sealedClient({ hostKey: identity.publicKey, hostId: sid, send: (text) => (sent.push(text), visitor.socket.send(text)), deliver: (text) => void plain.push(text) });
    visitor.socket.on('message', (data) => void client.receive(String(data)));

    client.begin();
    client.say(JSON.stringify({ kind: ToHost.Edit, ask: { at: MARKER } }));
    const heard = JSON.parse(await until(() => plain[0]));

    expect(client.state()).toBe(SealState.Sealed);
    expect(heard).toMatchObject({ kind: ToView.Status, text: EDITOR_ECHO });
    expect(JSON.stringify(heard)).toContain(MARKER);

    const relayView = [...through.seen, ...sent, ...visitor.inbox].join('\n');
    expect(relayView).not.toContain(MARKER);
    expect(relayView).not.toContain(EDITOR_ECHO);
    visitor.socket.terminate();
  });

  it('ignores a client that talks plain text to a sealed host', async () => {
    const sid = newSid();
    await connect(sid, true);
    const visitor = await openVisitor(relay, sid, SOCKET_PATH, await cookieOf(sid, 'editor', 'ada', 'Ada'));

    visitor.socket.send(JSON.stringify({ kind: ToHost.Edit, ask: { at: MARKER } }));
    await sleep(QUIET_MS);

    expect(visitor.inbox).toEqual([]);
    visitor.socket.terminate();
  });

  it('refuses a client that was given the wrong host key', async () => {
    const sid = newSid();
    await connect(sid, true);
    const visitor = await openVisitor(relay, sid, SOCKET_PATH, await cookieOf(sid, 'editor', 'ada', 'Ada'));
    const start = clientStart();

    visitor.socket.send(JSON.stringify({ kind: 'e2ee', ...start.hello }));
    const welcome = JSON.parse(await until(() => visitor.inbox[0]));
    const impostor = await hostKeyPair();

    expect(await clientFinish(impostor.publicKey, sid, start, welcome)).toBeNull();
    visitor.socket.terminate();
  });

  it('keeps the relay blind when the web editor talks through its sealed socket', async () => {
    const sid = newSid();
    const through = await connect(sid, true);
    const cookie = await cookieOf(sid, 'editor', 'ada', 'Ada');
    const raw = new WebSocket(`ws://${LOOPBACK}:${relay.port}${SOCKET_PATH}`, { headers: { host: `${sid}.localhost:${relay.port}`, cookie } });
    const wire: string[] = [];
    const original = raw.send.bind(raw);
    raw.send = ((data: string) => (wire.push(String(data)), original(data))) as typeof raw.send;
    raw.on('message', (data) => void wire.push(String(data)));
    const socket = sealedSocket(raw as never, { hostKey: identity.publicKey, hostId: sid });
    const heard: string[] = [];
    socket.addEventListener('message', (event) => void heard.push(String(event.data)));
    await new Promise<void>((resolve) => socket.addEventListener('open', () => resolve()));

    socket.send(JSON.stringify({ kind: ToHost.Edit, ask: { at: MARKER } }));
    const reply = await until(() => heard[0]);

    expect(reply).toContain(MARKER);
    expect([...through.seen, ...wire].join('\n')).not.toContain(MARKER);
    raw.terminate();
  });

  it('serves a plain client only when the host allows unsealed clients', async () => {
    const sid = newSid();
    await connect(sid, true, true);
    const visitor = await openVisitor(relay, sid, SOCKET_PATH, await cookieOf(sid, 'editor', 'ada', 'Ada'));

    visitor.socket.send(JSON.stringify({ kind: ToHost.Edit, ask: { at: MARKER } }));

    expect(await until(() => visitor.inbox[0])).toContain(EDITOR_ECHO);
    visitor.socket.terminate();
  });

  it('keeps the relay blind when the phone talks through its own sealed transport', async () => {
    const sid = newSid();
    const through = await connect(sid, true);
    const cookie = await cookieOf(sid, 'editor', 'ada', 'Ada');
    const original = globalThis.WebSocket;
    const wire: string[] = [];
    class Tapped extends WebSocket {
      constructor(url: string, protocols?: string | string[] | null, options?: object) {
        super(url, protocols ?? undefined, options);
        this.on('message', (data) => void wire.push(String(data)));
      }
      send(data: string, ...rest: unknown[]) {
        wire.push(String(data));
        (super.send as (...args: unknown[]) => void)(data, ...rest);
      }
    }
    globalThis.WebSocket = Tapped as never;

    try {
      const link = await openSocket({ url: `ws://${LOOPBACK}:${relay.port}${SOCKET_PATH}`, headers: { cookie, host: `${sid}.localhost:${relay.port}` }, seal: { hostKey: identity.publicKey, hostId: sid } });
      const heard: { kind: string }[] = [];
      link.listen((message) => void heard.push(message));

      link.send({ kind: ToHost.Edit, ask: { at: MARKER } } as never);
      const reply = await until(() => heard[0]);

      expect(JSON.stringify(reply)).toContain(MARKER);
      expect([...through.seen, ...wire].join('\n')).not.toContain(MARKER);
    } finally {
      globalThis.WebSocket = original;
    }
  });

  it('never opens the phone transport for a host that is not the pinned one', async () => {
    const sid = newSid();
    await connect(sid, true);
    const cookie = await cookieOf(sid, 'editor', 'ada', 'Ada');
    const original = globalThis.WebSocket;
    class Plain extends WebSocket {
      constructor(url: string, protocols?: string | string[] | null, options?: object) {
        super(url, protocols ?? undefined, options);
      }
    }
    globalThis.WebSocket = Plain as never;
    const impostor = await hostKeyPair();

    try {
      const opening = openSocket({ url: `ws://${LOOPBACK}:${relay.port}${SOCKET_PATH}`, headers: { cookie, host: `${sid}.localhost:${relay.port}` }, seal: { hostKey: impostor.publicKey, hostId: sid } });
      const outcome = await Promise.race([opening.then(() => 'opened'), sleep(1500).then(() => 'stayed shut')]);

      expect(outcome).toBe('stayed shut');
    } finally {
      globalThis.WebSocket = original;
    }
  });
});
