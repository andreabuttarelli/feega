import { afterEach, describe, expect, it } from 'vitest';
import { enroll } from './fake-phone';
import { lanAddress } from './phone-server';
import { editorServer, SocketOrigin, type EditorServer } from '../editor-server';

const memoryBook = () => {
  let text: string | null = null;

  return { read: () => text, write: (next: string) => void (text = next) };
};

let server: EditorServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

const post = (path: string, origin?: string) => fetch(`${server!.url.slice(0, -1)}${path}`, { method: 'POST', headers: origin ? { origin } : {} });

describe('the phone pairing page', () => {
  it('serves the page', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own, null, memoryBook());
    const page = await fetch(`${server.url}phone-pairing`);

    expect(page.status).toBe(200);
    expect(await page.text()).toContain('Allow a new phone');
  });

  it('refuses to switch on from another origin', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own, null, memoryBook());

    expect((await post('/phone-pairing/enable', 'http://evil.test')).status).toBe(403);
    expect((await post('/phone-pairing/enable')).status).toBe(403);
  });

  it('shows no offer until the owner allows a phone', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own, null, memoryBook());
    const state = await (await fetch(`${server.url}phone-pairing/state`)).json();

    expect(state.offer).toBeNull();
  });

  it.skipIf(!lanAddress())('offers a QR payload when the owner allows a phone, and takes it back', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own, null, memoryBook());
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
    server = await editorServer('.', 0, SocketOrigin.Own, null, memoryBook());
    const heard: unknown[] = [];
    server.transport.receive((message) => heard.push(message));
    const { offer } = await (await post('/phone-pairing/enable', server.url.slice(0, -1))).json();
    const { live } = await enroll(offer);

    live.say({ kind: 'proposals-list' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    server.transport.send({ kind: 'proposals', proposals: [] } as never);
    await live.until((heard) => heard.some((m) => m.kind === 'proposals'));

    expect(live.heard.some((m) => m.kind === 'proposals')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(heard).toEqual([{ kind: 'proposals-list', via: 'phone' }]);
    live.close();
  });

  it('lists the paired phones and removes one on request', async () => {
    server = await editorServer('.', 0, SocketOrigin.Own, null, memoryBook());
    const own = server.url.slice(0, -1);
    const { offer } = await (await post('/phone-pairing/enable', own)).json();
    const { paired, live } = await enroll(offer, 'Ada iPhone');
    const listed = await (await fetch(`${server.url}phone-pairing/state`)).json();

    expect(listed.devices).toMatchObject([{ id: paired.deviceId, name: 'Ada iPhone' }]);
    expect((await fetch(`${own}/phone-pairing/remove`, { method: 'POST', body: JSON.stringify({ id: paired.deviceId }) })).status).toBe(403);

    await fetch(`${own}/phone-pairing/remove`, { method: 'POST', headers: { origin: own }, body: JSON.stringify({ id: paired.deviceId }) });
    await live.until((heard) => heard.some((m) => m.kind === 'phone-refused'));

    expect(live.refusal()).toBe('removed');
    expect((await (await fetch(`${server.url}phone-pairing/state`)).json()).devices).toEqual([]);
  });
});
