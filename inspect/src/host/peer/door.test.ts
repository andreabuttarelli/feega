import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { editorServer } from '../editor-server';
import { PEER_HEADER, PEER_PATH } from './door';

const SECRET = 'a'.repeat(64);

const closers: (() => Promise<unknown>)[] = [];

afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

const server = async (secret: string | null = SECRET, counts: number[] = [], kept: (chat: string, mid: string) => boolean = () => true) => {
  const home = mkdtempSync(join(tmpdir(), 'feega-door-'));
  const storage = { read: () => null, write: () => undefined };
  const running = await editorServer(home, 0, undefined, null, storage, undefined, undefined, undefined, { secret: () => secret, peers: (count) => void counts.push(count), kept });
  closers.push(running.close);
  const heard: any[] = [];
  running.transport.receive((message) => void heard.push(message));

  return { running, heard };
};

const knock = (url: string, secret?: string) =>
  new Promise<WebSocket | null>((resolve) => {
    const socket = new WebSocket(`${url.replace('http', 'ws')}${PEER_PATH.slice(1)}`, { headers: secret ? { [PEER_HEADER]: secret } : {} });
    socket.once('open', () => (closers.push(async () => socket.terminate()), resolve(socket)));
    socket.once('error', () => resolve(null));
  });

const nextFrom = (socket: WebSocket) => new Promise<any>((resolve) => socket.once('message', (data) => resolve(JSON.parse(String(data)))));

describe('the door another project knocks on', () => {
  it('stays shut without the secret of this launch', async () => {
    const { running } = await server();

    expect(await knock(running.url)).toBeNull();
    expect(await knock(running.url, 'b'.repeat(64))).toBeNull();
    expect(await knock(running.url, 'short')).toBeNull();
  });

  it('stays shut when the desktop app gave none', async () => {
    const { running } = await server(null);

    expect(await knock(running.url, SECRET)).toBeNull();
  });

  it('takes only what a paired phone may say, and says who it came from', async () => {
    const { running, heard } = await server();
    const socket = (await knock(running.url, SECRET))!;

    const refused = nextFrom(socket);
    socket.send(JSON.stringify({ kind: 'file-write', path: 'a', chat: 'c' }));
    expect(await refused).toMatchObject({ kind: 'message-refused', of: 'file-write' });

    const taken = nextFrom(socket);
    socket.send(JSON.stringify({ kind: 'ai-send', chat: 'c', text: 'hi', mid: 'm1', cid: 'x1' }));
    expect(await taken).toEqual({ kind: 'peer-taken', cid: 'x1' });
    expect(heard).toEqual([{ kind: 'ai-send', chat: 'c', text: 'hi', mid: 'm1', via: 'phone' }]);
  });

  it('says it took a message only once the chat file holds it', async () => {
    const saved = new Set<string>();
    const { running, heard } = await server(SECRET, [], (chat, mid) => saved.has(`${chat}/${mid}`));
    const socket = (await knock(running.url, SECRET))!;
    const got: unknown[] = [];
    socket.on('message', (data) => void got.push(JSON.parse(String(data))));

    socket.send(JSON.stringify({ kind: 'ai-send', chat: 'c', text: 'hi', mid: 'm1', cid: 'x1' }));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(heard).toHaveLength(1);
    expect(got).toEqual([]);

    saved.add('c/m1');
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(got).toEqual([{ kind: 'peer-taken', cid: 'x1' }]);
  });

  it('tells it only what a paired phone may hear', async () => {
    const { running } = await server();
    const socket = (await knock(running.url, SECRET))!;

    const first = nextFrom(socket);
    running.transport.send({ kind: 'files', secret: true } as never);
    running.transport.send({ kind: 'ai-state', chat: 'c', state: 'busy' } as never);

    expect(await first).toMatchObject({ kind: 'ai-state' });
  });

  it('counts who is connected', async () => {
    const counts: number[] = [];
    const { running } = await server(SECRET, counts);
    const socket = (await knock(running.url, SECRET))!;
    socket.close();
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(counts).toEqual([1, 0]);
  });
});
