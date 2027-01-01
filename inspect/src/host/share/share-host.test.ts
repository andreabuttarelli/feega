import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';
import { CloudError, CloudFailure, VisitorRole } from '../cloud-api';
import { FrameType, decodeFrame, jsonOf, type Frame } from '../../../../packages/share-protocol/src/frame';
import { shareHost, type ShareApi } from './share-host';

let closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((close) => close()));

async function relay(accept: boolean) {
  const tokens: string[] = [];
  const frames: Frame[] = [];
  const server = createServer();
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    tokens.push((request.headers.authorization ?? '').replace('Bearer ', '') || (new URL(request.url ?? '', 'http://x').searchParams.get('token') ?? ''));
    accept ? wss.handleUpgrade(request, socket, head, (peer) => peer.on('message', (data: Buffer) => void frames.push(decodeFrame(new Uint8Array(data))!))) : socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  closers.push(() => (wss.close(), server.closeAllConnections(), server.close()));
  return { url: `ws://127.0.0.1:${(server.address() as AddressInfo).port}/host`, tokens, frames };
}

function apiStub(over: Partial<ShareApi> = {}) {
  const calls: { started: [string, VisitorRole, string][]; closed: string[]; members: [string, string, VisitorRole][]; removed: [string, string][]; beats: string[] } = { started: [], closed: [], members: [], removed: [], beats: [] };
  const api: ShareApi = {
    startSession: async (name, role, visibility) => (calls.started.push([name, role, visibility]), { id: 'sess-1', url: 'https://abcdefghij.sessions.test', hostToken: 'host-jwt', expiresAt: '2026-11-22T00:00:00Z' }),
    closeSession: async (id) => (calls.closed.push(id), { snapshotUploadUrl: 'https://storage.test/upload?sig=1' }),
    setMember: async (id, userId, role) => (calls.members.push([id, userId, role]), {}),
    removeMember: async (id, userId) => (calls.removed.push([id, userId]), {}),
    heartbeat: async (id) => (calls.beats.push(id), { ok: true }),
    profileName: async () => 'Grace',
    cloudPlan: async () => ({ state: 'solo_free', editors: 1, seats: 0, shareLink: true, shareOrg: true }),
    hostTicket: async (id) => ({ ticket: `ticket-for-${id}`, expiresIn: 60 }),
    ...over
  };
  return { api, calls };
}

describe('shareHost project link', () => {
  it('starts the session under the team project of the request', async () => {
    const { url } = await relay(true);
    const { api } = apiStub();
    const started: unknown[][] = [];
    const host = shareHost({ api: { ...api, startSession: async (...args) => (started.push(args), api.startSession(...args)) }, relayUrl: url, send: fetch });

    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/', teamProjectId: 'p1' });

    expect(started).toEqual([['a', 'editor', 'link', 'p1', undefined]]);
    await host.stop('sess-1');
  });

  it('sends the repo of the folder with the team project', async () => {
    const { url } = await relay(true);
    const { api } = apiStub();
    const started: unknown[][] = [];
    const host = shareHost({ api: { ...api, startSession: async (...args) => (started.push(args), api.startSession(...args)) }, relayUrl: url, send: fetch });

    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/', teamProjectId: 'p1', repo: 'acme/shop' });

    expect(started).toEqual([['a', 'editor', 'link', 'p1', 'acme/shop']]);
    await host.stop('sess-1');
  });
});

describe('shareHost heartbeat', () => {
  const BEAT_MS = 20;
  const settle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it('beats right after the tunnel is up and then on every interval', async () => {
    const { url } = await relay(true);
    const { api, calls } = apiStub();
    const host = shareHost({ api, relayUrl: url, send: fetch, heartbeatMs: BEAT_MS });

    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });
    await settle(BEAT_MS * 4);

    expect(calls.beats.length).toBeGreaterThanOrEqual(3);
    expect(new Set(calls.beats)).toEqual(new Set(['sess-1']));
    await host.stop('sess-1');
  });

  it('stops beating once the session is stopped', async () => {
    const { url } = await relay(true);
    const { api, calls } = apiStub();
    const host = shareHost({ api, relayUrl: url, send: fetch, heartbeatMs: BEAT_MS });
    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });
    await host.stop('sess-1');
    const count = calls.beats.length;

    await settle(BEAT_MS * 4);

    expect(calls.beats.length).toBe(count);
  });

  it('keeps sharing when a beat fails', async () => {
    const { url } = await relay(true);
    const { api, calls } = apiStub({ heartbeat: async () => Promise.reject(new Error('offline')) });
    const host = shareHost({ api, relayUrl: url, send: fetch, heartbeatMs: BEAT_MS });
    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });

    await settle(BEAT_MS * 3);

    await host.stop('sess-1');
    expect(calls.closed).toEqual(['sess-1']);
  });
});

describe('shareHost', () => {
  it('opens a cloud session, connects the tunnel and returns the link', async () => {
    const { url, tokens } = await relay(true);
    const { api, calls } = apiStub();
    const host = shareHost({ api, relayUrl: url, send: fetch });

    const info = await host.start({ dir: '/work/My App', editorUrl: 'http://127.0.0.1:1/' });

    expect(info).toEqual({ id: 'sess-1', url: 'https://abcdefghij.sessions.test', expiresAt: '2026-11-22T00:00:00Z' });
    expect(calls.started).toEqual([['My App', VisitorRole.Editor, 'link']]);
    expect(tokens).toEqual(['host-jwt']);
    await host.stop('sess-1');
  });

  it('connects with a short ticket from the server, keeping the long token for older servers', async () => {
    const { url, tokens } = await relay(true);
    const { api } = apiStub({ hostTicket: async (id) => ({ ticket: `ticket-for-${id}`, expiresIn: 60 }) });
    const host = shareHost({ api, relayUrl: url, send: fetch });

    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });

    expect(tokens).toEqual(['ticket-for-sess-1']);
    await host.stop('sess-1');
  });

  it('shares with collaborators only when asked', async () => {
    const { url } = await relay(true);
    const { api, calls } = apiStub();
    const host = shareHost({ api, relayUrl: url, send: fetch });

    await host.start({ dir: '/work/app', editorUrl: 'http://127.0.0.1:1/', visibility: 'org' });

    expect(calls.started[0][2]).toBe('org');
    await host.stop('sess-1');
  });

  it('reads both share rights from the Cloud plan', async () => {
    const { url } = await relay(true);
    const { api } = apiStub({ cloudPlan: async () => ({ state: 'solo_free', editors: 1, seats: 0, shareLink: false, shareOrg: false }) });
    const host = shareHost({ api, relayUrl: url, send: fetch });

    expect(await host.plan()).toEqual({ shareLink: false, shareOrg: false });
  });

  it('passes the plan error through without connecting', async () => {
    const { url, tokens } = await relay(true);
    const { api } = apiStub({ startSession: async () => Promise.reject(new CloudError(CloudFailure.PlanRequired, 'Feega Cloud needs a paid plan', 402)) });
    const host = shareHost({ api, relayUrl: url, send: fetch });

    await expect(host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' })).rejects.toMatchObject({ failure: CloudFailure.PlanRequired });
    expect(tokens).toEqual([]);
  });

  it('closes the session again when the relay refuses it', async () => {
    const { url } = await relay(false);
    const { api, calls } = apiStub();
    const host = shareHost({ api, relayUrl: url, send: fetch });

    await expect(host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' })).rejects.toThrow(/401/);
    expect(calls.closed).toEqual(['sess-1']);
  });

  it('on stop closes the session and uploads the final snapshot', async () => {
    const { url } = await relay(true);
    const app = createServer((_request, response) => response.writeHead(200, { 'content-type': 'text/html' }).end('<h1>final</h1>'));
    await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
    closers.push(() => app.close());
    const uploads: { url: string; method?: string; size: number }[] = [];
    const send = (async (target: string, init?: RequestInit) => {
      if (target.startsWith('https://storage.test')) {
        uploads.push({ url: target, method: init?.method, size: (init?.body as Uint8Array).length });
        return new Response(null, { status: 200 });
      }
      return fetch(target, init);
    }) as typeof fetch;
    const { api, calls } = apiStub();
    const host = shareHost({ api, relayUrl: url, send });
    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/', appUrl: `http://127.0.0.1:${(app.address() as AddressInfo).port}/` });

    await host.stop('sess-1');

    expect(calls.closed).toEqual(['sess-1']);
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatchObject({ url: 'https://storage.test/upload?sig=1', method: 'PUT' });
    expect(uploads[0].size).toBeGreaterThan(20);
  });

  it('closes the session even when no snapshot can be taken', async () => {
    const { url } = await relay(true);
    const { api, calls } = apiStub();
    const host = shareHost({ api, relayUrl: url, send: fetch });
    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });

    await host.stop('sess-1');

    expect(calls.closed).toEqual(['sess-1']);
  });

  it('promotes through the api, then tells the tunnel', async () => {
    const { url, frames } = await relay(true);
    const { api, calls } = apiStub();
    const host = shareHost({ api, relayUrl: url, send: fetch });
    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });

    await host.setRole('sess-1', 'ada', 'editor');

    expect(calls.members).toEqual([['sess-1', 'ada', VisitorRole.Editor]]);
    await expect.poll(() => frames.filter((f) => f.type === FrameType.Role).map((f) => jsonOf(f))).toEqual([{ userId: 'ada', role: 'editor' }]);
    await host.stop('sess-1');
  });

  it('does not tell the tunnel when the api refuses the promotion', async () => {
    const { url, frames } = await relay(true);
    const { api } = apiStub({ setMember: async () => Promise.reject(new CloudError(CloudFailure.SeatsExhausted, 'No editor seats left', 402)) });
    const host = shareHost({ api, relayUrl: url, send: fetch });
    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });

    await expect(host.setRole('sess-1', 'ada', 'editor')).rejects.toMatchObject({ failure: CloudFailure.SeatsExhausted });
    await host.stop('sess-1');

    expect(frames.some((f) => f.type === FrameType.Role)).toBe(false);
  });

  describe('removing a visitor', () => {
    const USER = '5b0fa3d1-1d7e-4d3a-9d2f-0e3a8f6b7c11';

    it('tells the tunnel and records it for good, so the link stays shut to them', async () => {
      const { url, frames } = await relay(true);
      const { api, calls } = apiStub();
      const host = shareHost({ api, relayUrl: url, send: fetch });
      await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });

      host.kick('sess-1', USER);

      await expect.poll(() => frames.filter((f) => f.type === FrameType.Kick).map((f) => jsonOf(f))).toEqual([{ userId: USER }]);
      expect(calls.removed).toEqual([['sess-1', USER]]);
      await host.stop('sess-1');
    });

    it('does not record a guest, who has no account to remove', async () => {
      const { url } = await relay(true);
      const { api, calls } = apiStub();
      const host = shareHost({ api, relayUrl: url, send: fetch });
      await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });

      host.kick('sess-1', 'guest:1234');

      expect(calls.removed).toEqual([]);
      await host.stop('sess-1');
    });

    it('still removes them from the tunnel when the record cannot be saved, for instance on an older server', async () => {
      const { url, frames } = await relay(true);
      const { api } = apiStub({ removeMember: async () => Promise.reject(new CloudError(CloudFailure.Http, 'not found', 404)) });
      const host = shareHost({ api, relayUrl: url, send: fetch });
      await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });

      host.kick('sess-1', USER);

      await expect.poll(() => frames.some((f) => f.type === FrameType.Kick)).toBe(true);
      await host.stop('sess-1');
    });
  });

  it('sends the close frame on stop so visitors land on the snapshot', async () => {
    const { url, frames } = await relay(true);
    const { api } = apiStub();
    const host = shareHost({ api, relayUrl: url, send: fetch });
    await host.start({ dir: '/a', editorUrl: 'http://127.0.0.1:1/' });

    await host.stop('sess-1');

    await expect.poll(() => frames.some((f) => f.type === FrameType.Close)).toBe(true);
  });

  it('refuses to stop a session it does not hold', async () => {
    const { api } = apiStub();

    await expect(shareHost({ api, relayUrl: 'ws://x', send: fetch }).stop('nope')).rejects.toThrow(/not sharing/);
  });
});
