import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { ConnectionKind, connect, type ConnectPorts } from './connect';
import { loadDeviceKey } from './device-key';
import { parsePairing, socketUrls, type Computer } from './host-pair';
import { Outbox } from './outbox';
import { pairComputer } from './pair-computer';
import { PairingLost } from './phone-auth';
import { openSocket } from './socket-link';

const CLI = process.env.FEEGA_E2E_CLI;
const EDITOR_PORT = 5392;
const EDITOR = `http://127.0.0.1:${EDITOR_PORT}`;

const secrets = new Map<string, string>();
const store = { get: async (k: string) => secrets.get(k) ?? null, set: async (k: string, v: string) => void secrets.set(k, v), remove: async (k: string) => void secrets.delete(k) };

let host: ChildProcess | null = null;
const book = join(mkdtempSync(join(tmpdir(), 'feega-e2e-')), 'phone-pairing.json');

async function startEditor() {
  host = spawn('node', [CLI!, '--url', 'http://127.0.0.1:5391', '--port', String(EDITOR_PORT), '--no-open'], { env: { ...process.env, FEEGA_PHONE_BOOK: book, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${EDITOR}/phone-pairing/state`).then((r) => r.ok, () => false)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('editor did not start');
}

async function stopEditor(signal: NodeJS.Signals = 'SIGTERM') {
  host?.kill(signal);
  await new Promise((resolve) => setTimeout(resolve, 800));
}

const ports = (computer: Computer): ConnectPorts => ({
  lan: async () => {
    const key = await loadDeviceKey(store, computer.hostId);
    const [url, ...alternates] = socketUrls(computer, `device=${computer.deviceId}`);

    return { url, alternates, seal: { hostKey: computer.hostKey, hostId: computer.hostId }, phone: { auth: { kind: 'prove', deviceId: computer.deviceId, hostId: computer.hostId, sign: key.sign }, done: () => undefined } };
  },
  relay: async () => Promise.reject(new Error('no')),
  project: async () => Promise.reject(new Error('no')),
  link: async () => Promise.reject(new Error('no')),
  open: openSocket
});

const post = (path: string, body?: object) => fetch(`${EDITOR}/phone-pairing${path}`, { method: 'POST', headers: { origin: EDITOR }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

afterAll(() => void host?.kill('SIGTERM'));

describe.skipIf(!CLI)('a real npx feega and the phone transport', () => {
  let computer: Computer;
  const memoryOutbox = () => {
    let held: string | null = null;

    return Outbox.open({ load: async () => held, save: async (text) => void (held = text) }, () => `m${Math.random()}`);
  };

  it('pairs, lists chats, restarts the app, restarts the editor, and is refused once removed', async () => {
    (globalThis as any).WebSocket = WebSocket;
    await startEditor();
    const state = await post('/enable');
    const offer = parsePairing(state.payload)!;
    computer = await pairComputer(offer, { key: (hostId) => loadDeviceKey(store, hostId), open: openSocket, deviceName: () => 'E2E phone' });

    const first = await connect({ kind: ConnectionKind.Lan, computer }, ports(computer), await memoryOutbox());
    expect(Array.isArray(await first.listThreads())).toBe(true);
    expect((await (await fetch(`${EDITOR}/phone-pairing/state`)).json()).devices).toHaveLength(1);

    const afterAppRestart = await connect({ kind: ConnectionKind.Lan, computer }, ports(computer), await memoryOutbox());
    expect(Array.isArray(await afterAppRestart.listThreads())).toBe(true);

    await stopEditor();
    await startEditor();
    const afterEditorRestart = await connect({ kind: ConnectionKind.Lan, computer }, ports(computer), await memoryOutbox());
    expect(Array.isArray(await afterEditorRestart.listThreads())).toBe(true);

    const second = parsePairing((await post('/enable')).payload)!;
    await pairComputer(second, { key: (hostId) => loadDeviceKey(((m) => ({ get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: string) => void m.set(k, v), remove: async (k: string) => void m.delete(k) }))(new Map<string, string>()), hostId), open: openSocket, deviceName: () => 'Second phone' });
    const { devices } = await (await fetch(`${EDITOR}/phone-pairing/state`)).json();
    await post('/remove', { id: devices.find((d: { name: string }) => d.name === 'E2E phone').id });

    await expect(connect({ kind: ConnectionKind.Lan, computer }, ports(computer), await memoryOutbox())).rejects.toBeInstanceOf(PairingLost);
  }, 60_000);

  it('a host killed mid-session is noticed, nothing is lost while it is away, and the waiting message is delivered once when it returns', async () => {
    (globalThis as any).WebSocket = WebSocket;
    await stopEditor('SIGKILL');
    await startEditor();
    const offer = parsePairing((await post('/enable')).payload)!;
    computer = await pairComputer(offer, { key: (hostId) => loadDeviceKey(store, hostId), open: openSocket, deviceName: () => 'Crash phone' });
    let held: string | null = null;
    const outbox = await Outbox.open({ load: async () => held, save: async (text) => void (held = text) }, () => `m${Math.random()}`);

    const live = await connect({ kind: ConnectionKind.Lan, computer }, ports(computer), outbox);
    const noticed = new Promise<number>((resolve) => {
      const killedAt = Date.now();
      live.closed(() => resolve(Date.now() - killedAt));
    });
    await stopEditor('SIGKILL');

    const took = await noticed;
    expect(took).toBeLessThan(5000);

    outbox.add({ kind: 'ai-cancel', chat: 'e2e-no-such-chat' });
    await expect(connect({ kind: ConnectionKind.Lan, computer }, ports(computer), outbox)).rejects.toThrow();
    expect(outbox.waiting()).toHaveLength(1);

    await startEditor();
    await connect({ kind: ConnectionKind.Lan, computer }, ports(computer), outbox);
    for (let i = 0; i < 50 && outbox.waiting().length > 0; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    expect(outbox.waiting()).toHaveLength(0);
  }, 90_000);

  it('a host that stops answering without closing the socket is dropped by the ping within twenty seconds, and reachable again once it resumes', async () => {
    (globalThis as any).WebSocket = WebSocket;
    await stopEditor('SIGKILL');
    await startEditor();
    const offer = parsePairing((await post('/enable')).payload)!;
    computer = await pairComputer(offer, { key: (hostId) => loadDeviceKey(store, hostId), open: openSocket, deviceName: () => 'Silent phone' });

    const live = await connect({ kind: ConnectionKind.Lan, computer }, ports(computer), null);
    const noticed = new Promise<number>((resolve) => {
      const frozenAt = Date.now();
      live.closed(() => resolve(Date.now() - frozenAt));
    });
    host?.kill('SIGSTOP');

    expect(await noticed).toBeLessThan(20_000);

    host?.kill('SIGCONT');
    await new Promise((resolve) => setTimeout(resolve, 500));
    const again = await connect({ kind: ConnectionKind.Lan, computer }, ports(computer), null);

    expect(Array.isArray(await again.listThreads())).toBe(true);
  }, 90_000);
});
