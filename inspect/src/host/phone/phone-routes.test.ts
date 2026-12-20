import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { lanAddress } from './phone-server';
import { editorServer, SocketOrigin, type EditorServer } from '../editor-server';

let server: EditorServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

const post = (path: string, origin?: string) => fetch(`${server!.url.slice(0, -1)}${path}`, { method: 'POST', headers: origin ? { origin } : {} });

describe('the phone pairing page', () => {
  it('serves the page', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const page = await fetch(`${server.url}phone-pairing`);

    expect(page.status).toBe(200);
    expect(await page.text()).toContain('Allow phone');
  });

  it('refuses to switch on from another origin', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);

    expect((await post('/phone-pairing/enable', 'http://evil.test')).status).toBe(403);
    expect((await post('/phone-pairing/enable')).status).toBe(403);
  });

  it('shows no offer until the owner allows a phone', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const state = await (await fetch(`${server.url}phone-pairing/state`)).json();

    expect(state.offer).toBeNull();
  });

  it.skipIf(!lanAddress())('offers a QR payload when the owner allows a phone, and takes it back', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const own = server.url.slice(0, -1);
    const on = await post('/phone-pairing/enable', own);
    const body = await on.json();

    expect(body.offer.token).toMatch(/\S/);
    expect(body.payload).toContain('feega://pair');
    expect(body.svg).toContain('<svg');

    await post('/phone-pairing/disable', own);
    expect((await (await fetch(`${server.url}phone-pairing/state`)).json()).offer).toBeNull();
  });

  it.skipIf(!lanAddress())('relays the editor messages to a paired phone and back', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own);
    const heard: unknown[] = [];
    server.transport.receive((message) => heard.push(message));
    const { offer } = await (await post('/phone-pairing/enable', server.url.slice(0, -1))).json();
    const { session } = await (await fetch(`http://${offer.host}:${offer.port}/pair`, { method: 'POST', body: JSON.stringify({ token: offer.token }) })).json();
    const phone = new WebSocket(`ws://${offer.host}:${offer.port}/phone?session=${session}`);
    const received = new Promise<string>((resolve) => phone.once('message', (data) => resolve(String(data))));
    await new Promise((resolve) => phone.once('open', resolve));

    phone.send(JSON.stringify({ kind: 'proposals-list' }));
    server.transport.send({ kind: 'proposals', proposals: [] } as never);

    expect(JSON.parse(await received).kind).toBe('proposals');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(heard).toEqual([{ kind: 'proposals-list' }]);
    phone.close();
  });
});
