import { request, type IncomingMessage, type ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { Approver, SOCKET_PATH, ToView } from '../messages';
import { editorServer, SocketOrigin, type EditorServer } from './editor-server';
import { Place } from './share/standing';
import { MAX_WAITING_BYTES } from './socket-relay';
import { CONTEXT_HEADER, enroll } from './share/visitor-registry';

let server: EditorServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

const opened = (url: string, origin?: string) =>
  new Promise<boolean>((resolve) => {
    const socket = new WebSocket(`${url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, origin ? { origin } : {});
    socket.once('open', () => (socket.close(), resolve(true)));
    socket.once('error', () => resolve(false));
  });

describe('the editor socket', () => {
  it('takes only its own page when the editor runs on this machine', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);

    expect(await opened(server.url)).toBe(false);
    expect(await opened(server.url, 'http://evil.test')).toBe(false);
    expect(await opened(server.url, server.url.slice(0, -1))).toBe(true);
  });

  it('takes the socket tunneled from the browser page that runs the VM', async () => {
    server = await editorServer('.', 0, SocketOrigin.Tunneled);

    expect(await opened(server.url)).toBe(true);
  });

  it('survives garbage frames and ignores binary ones', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const received: unknown[] = [];
    server.transport.receive((message) => received.push(message));
    const socket = new WebSocket(`${server.url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, { origin: server.url.slice(0, -1) });
    await new Promise((resolve) => socket.once('open', resolve));

    socket.send('not json');
    socket.send(Buffer.from('not json'));
    socket.send(Buffer.from(JSON.stringify({ kind: 'revert' })));
    socket.send(JSON.stringify({ kind: 'ready' }));

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(received).toEqual([{ kind: 'ready' }]);
    socket.close();
  });

  it('lets go of a page that stopped reading, instead of keeping all it missed', async () => {
    let cut = false;
    server = await editorServer('.', 0, SocketOrigin.Own, null, undefined, { failed: () => undefined, socketClosed: () => (cut = true) });
    const socket = new WebSocket(`${server.url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, { origin: server.url.slice(0, -1) });
    await new Promise((resolve) => socket.once('open', resolve));
    socket.pause();
    const text = 'x'.repeat(MAX_WAITING_BYTES / 8);

    for (let sent = 0; sent < MAX_WAITING_BYTES * 2; sent += text.length) {
      server.transport.send({ kind: ToView.Status, text });
    }

    await expect.poll(() => cut, { timeout: 4000 }).toBe(true);
    socket.terminate();
  });

  it.each([
    ['throws', () => { throw new Error('no such view'); }],
    ['rejects', () => Promise.reject(new Error('no such view'))]
  ])('keeps answering after a message whose handler %s', async (_how, fail) => {
    const failures: string[] = [];
    server = await editorServer('.', 0, SocketOrigin.Own, null, undefined, { failed: (kind, error) => failures.push(`${kind}: ${error.message}`), socketClosed: () => undefined });
    const received: string[] = [];
    server.transport.receive((message) => {
      received.push(message.kind);

      return message.kind === 'ready' ? fail() : undefined;
    });
    const socket = new WebSocket(`${server.url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, { origin: server.url.slice(0, -1) });
    await new Promise((resolve) => socket.once('open', resolve));

    socket.send(JSON.stringify({ kind: 'ready' }));
    socket.send(JSON.stringify({ kind: 'revert' }));

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(received).toEqual(['ready', 'revert']);
    expect(failures).toEqual(['ready: no such view']);
    socket.close();
  });

  it('answers an edit when its handler is done, not before', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    let finish: () => void = () => undefined;
    server.transport.receive(() => new Promise<void>((resolve) => (finish = resolve)));
    const socket = new WebSocket(`${server.url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, { origin: server.url.slice(0, -1) });
    const heard: string[] = [];
    socket.on('message', (data) => heard.push(String(data)));
    await new Promise((resolve) => socket.once('open', resolve));
    socket.send(JSON.stringify({ kind: 'edit', editId: 'one' }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(heard).toEqual([]);

    finish();

    await vi.waitFor(() => expect(heard).toEqual(['{"kind":"edit-answered","editId":"one"}']));
    socket.close();
  });

  it('serializes a broadcast once across multiple sockets and skips closed ones', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const origin = server.url.slice(0, -1);
    const first = new WebSocket(`${server.url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, { origin });
    const second = new WebSocket(`${server.url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, { origin });
    await Promise.all([new Promise((resolve) => first.once('open', resolve)), new Promise((resolve) => second.once('open', resolve))]);
    const heardFirst: string[] = [];
    const heardSecond: string[] = [];
    first.on('message', (data) => heardFirst.push(String(data)));
    second.on('message', (data) => heardSecond.push(String(data)));

    const stringify = vi.spyOn(JSON, 'stringify');
    server.transport.send({ kind: 'phase', text: 'ready' } as never);
    expect(stringify).toHaveBeenCalledTimes(1);
    stringify.mockRestore();

    await vi.waitFor(() => {
      expect(heardFirst).toEqual(['{"kind":"phase","text":"ready"}']);
      expect(heardSecond).toEqual(['{"kind":"phase","text":"ready"}']);
    });

    first.close();
    server.transport.send({ kind: 'phase', text: 'after-close' } as never);
    await vi.waitFor(() => expect(heardSecond).toHaveLength(2));
    second.close();
  });

  it('keeps what a reconnected page hands over until the session is there to hear it', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const socket = new WebSocket(`${server.url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, { origin: server.url.slice(0, -1) });
    await new Promise((resolve) => socket.once('open', resolve));
    socket.send(JSON.stringify({ kind: 'edit' }));
    socket.send(JSON.stringify({ kind: 'revert' }));
    await new Promise((resolve) => setTimeout(resolve, 100));

    const received: string[] = [];
    server.transport.receive((message) => received.push(message.kind));

    expect(received).toEqual(['edit', 'revert']);
    socket.close();
  });

  describe('a socket tunneled for a visitor', () => {
    const viewer = () => ({ userId: 'vera', name: 'Vera', role: 'viewer' as 'viewer' | 'editor' });

    let received: unknown[] = [];

    async function connect(context?: string) {
      if (!server) {
        received = [];
        server = await editorServer('.', 0, SocketOrigin.Own);
        server.transport.receive((message) => received.push(message));
      }
      const headers = { origin: server.url.slice(0, -1), ...(context && { [CONTEXT_HEADER]: context }) };
      const socket = new WebSocket(`${server.url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, { headers });
      await new Promise((resolve) => socket.once('open', resolve));
      const say = async (message: object) => (socket.send(JSON.stringify(message)), new Promise((resolve) => setTimeout(resolve, 60)));

      return { socket, received, say };
    }

    it('hears what a viewer may say, signed by the viewer, and nothing that changes the project', async () => {
      const { header } = enroll(viewer());
      const { socket, received, say } = await connect(header);

      await say({ kind: 'revert', id: 1 });
      await say({ kind: 'plugin-install' });
      await say({ kind: 'routes', by: { userId: 'someone-else', name: 'X' } });

      expect(received).toEqual([{ kind: 'routes', by: { userId: 'vera', name: 'Vera', approver: Approver.Nobody } }]);
      socket.close();
    });

    it('follows the role the host gives later', async () => {
      const visitor = viewer();
      const { header } = enroll(visitor);
      const { socket, received, say } = await connect(header);

      visitor.role = 'editor';
      await say({ kind: 'revert', id: 1 });

      expect(received).toEqual([{ kind: 'revert', id: 1, by: { userId: 'vera', name: 'Vera', approver: Approver.Host } }]);
      socket.close();
    });

    it('hears nothing from a socket whose context nobody made', async () => {
      const never = await connect('not-an-enrolled-context');
      await never.say({ kind: 'routes' });

      expect(received).toEqual([]);
      never.socket.close();
    });

    it('frees what a visitor was editing when they leave, even if they were forgotten first', async () => {
      const edit = { kind: 'edit', ask: { at: 'a.tsx:1:1', prop: 'color', value: 'red' } };
      const ada = enroll({ userId: 'ada', name: 'Ada', role: 'editor' });
      const bo = enroll({ userId: 'bo', name: 'Bo', role: 'editor' });
      const first = await connect(ada.header);
      const second = await connect(bo.header);

      await first.say(edit);
      await second.say(edit);
      expect(received).toHaveLength(1);

      ada.leave();
      first.socket.close();
      await new Promise((resolve) => setTimeout(resolve, 100));
      await second.say(edit);

      expect(received).toHaveLength(2);
      second.socket.close();
    });

    it('trusts a socket with no context, which is the host own page', async () => {
      const { socket, received, say } = await connect();

      await say({ kind: 'revert', id: 1 });

      expect(received).toEqual([{ kind: 'revert', id: 1 }]);
      socket.close();
    });
  });
});

const statusWithHost = (url: string, host: string) =>
  new Promise<number>((resolve, reject) => {
    const { port } = new URL(url);
    const req = request({ host: '127.0.0.1', port, path: '/', headers: { host } }, (res) => (res.resume(), resolve(res.statusCode ?? 0)));
    req.on('error', reject);
    req.end();
  });

describe('the editor page and the Host header', () => {
  it('answers its own names and refuses a foreign one when it runs on this machine', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const { port } = new URL(server.url);

    expect(await statusWithHost(server.url, `localhost:${port}`)).not.toBe(403);
    expect(await statusWithHost(server.url, `rebind.example:${port}`)).toBe(403);
  });

  it('leaves the host alone when the editor is tunneled', async () => {
    server = await editorServer('.', 0, SocketOrigin.Tunneled);

    expect(await statusWithHost(server.url, 'vm.example')).not.toBe(403);
  });
});

describe('the editor page and framing', () => {
  const headersOf = async (url: string) => (await fetch(url)).headers;

  it('is framed only by itself when it runs on this machine', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const headers = await headersOf(server.url);

    expect(headers.get('content-security-policy')).toBe("frame-ancestors 'self'");
    expect(headers.get('x-frame-options')).toBe('SAMEORIGIN');
  });

  it('is framed neither by the previewed site on another port nor by an outside page', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const editor = new URL(server.url).origin;
    const rule = (await headersOf(server.url)).get('content-security-policy')!.split(';').find((one) => one.trim().startsWith('frame-ancestors'))!;
    const framedBy = (parent: string) => rule.trim().split(/\s+/).slice(1).some((source) => (source === "'self'" ? parent === editor : new URL(source).origin === parent));

    expect(framedBy(editor)).toBe(true);
    expect(framedBy('http://127.0.0.1:5173')).toBe(false);
    expect(framedBy('http://localhost:5173')).toBe(false);
    expect(framedBy('https://example.com')).toBe(false);
  });

  it('asks for its own agent cluster, apart from the app', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);

    expect((await headersOf(server.url)).get('origin-agent-cluster')).toBe('?1');
  });

  it('can be framed only by Feega when it is tunneled', async () => {
    server = await editorServer('.', 0, SocketOrigin.Tunneled);
    const headers = await headersOf(server.url);

    expect(headers.get('content-security-policy')).toBe("frame-ancestors 'self' https://oh.feega.app");
    expect(headers.get('x-frame-options')).toBeNull();
  });
});

describe('the editor assets', () => {
  it('answers 404 for a bundle file that is not built', async () => {
    server = await editorServer('/nonexistent-webview-dir', 0, SocketOrigin.Own);

    const reply = await fetch(`${server.url}panel.css`);

    expect(reply.status).toBe(404);
  });
});

describe("the editor page the server serves", () => {
  it("carries the Feega icon on the page itself, so a project favicon never shows", async () => {
    server = await editorServer(".", 0, SocketOrigin.Tunneled, null, undefined, undefined, Place.CloudMachine);
    const page = await (await fetch(server.url)).text();

    expect(page).toContain("<link rel=\"icon\" type=\"image/svg+xml\" href=\"data:image/svg+xml,");
  });
});

describe('a route the host keeps for itself', () => {
  it('answers it before the editor pages, and leaves every other request to them', async () => {
    const mine = async (asked: IncomingMessage, answered: ServerResponse) => {
      if (asked.url !== '/__mine') {
        return false;
      }
      answered.writeHead(200).end('mine');

      return true;
    };
    server = await editorServer('.', 0, SocketOrigin.Own, null, undefined, undefined, Place.Computer, undefined, undefined, mine);
    const base = server.url;

    const get = (path: string) =>
      new Promise<{ status: number; text: string }>((resolve) => {
        request(`${base}${path.slice(1)}`, (response) => {
          let text = '';
          response.on('data', (chunk) => (text += chunk));
          response.on('end', () => resolve({ status: response.statusCode ?? 0, text }));
        }).end();
      });

    expect(await get('/__mine')).toEqual({ status: 200, text: 'mine' });
    expect((await get('/nothing')).status).toBe(404);
  });
});
