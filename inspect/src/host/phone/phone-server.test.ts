import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { Pairing } from './pairing';
import { PHONE_SOCKET_PATH, phoneServer, type PhoneServer } from './phone-server';

let server: PhoneServer | null = null;

afterEach(async () => {
  await server?.disable();
  server = null;
});

const adopted: WebSocket[] = [];

const started = () => {
  server = phoneServer({ pairing: new Pairing(), adopt: (socket) => void adopted.push(socket as unknown as WebSocket), address: () => '127.0.0.1' });

  return server;
};

const pair = (offer: { host: string; port: number }, token: string) =>
  fetch(`http://${offer.host}:${offer.port}/pair`, { method: 'POST', body: JSON.stringify({ token }) });

const opens = (offer: { host: string; port: number }, session: string) =>
  new Promise<boolean>((resolve) => {
    const socket = new WebSocket(`ws://${offer.host}:${offer.port}${PHONE_SOCKET_PATH}?session=${session}`);
    socket.once('open', () => (socket.close(), resolve(true)));
    socket.once('error', () => resolve(false));
  });

describe('the phone server', () => {
  it('does not listen until the owner allows a phone', async () => {
    expect(started().offer()).toBeNull();
  });

  it('trades the token for a session, once', async () => {
    const offer = await started().enable();
    const first = await pair(offer, offer.token);
    const second = await pair(offer, offer.token);

    expect(first.status).toBe(200);
    expect(typeof (await first.json()).session).toBe('string');
    expect(second.status).toBe(401);
  });

  it('answers the preflight of a browser pairing from another origin', async () => {
    const offer = await started().enable();
    const reply = await fetch(`http://${offer.host}:${offer.port}/pair`, { method: 'OPTIONS', headers: { origin: 'http://localhost:8081', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });

    expect(reply.status).toBe(204);
    expect(reply.headers.get('access-control-allow-origin')).toBe('*');
    expect(reply.headers.get('access-control-allow-methods')).toContain('POST');
    expect(reply.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('content-type');
  });

  it('lets the browser read the pairing reply, and nothing else', async () => {
    const offer = await started().enable();
    const paired = await pair(offer, offer.token);
    const elsewhere = await fetch(`http://${offer.host}:${offer.port}/other`, { method: 'OPTIONS' });

    expect(paired.headers.get('access-control-allow-origin')).toBe('*');
    expect(elsewhere.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('takes a socket only with a session it issued', async () => {
    const offer = await started().enable();
    const { session } = await (await pair(offer, offer.token)).json();

    expect(await opens(offer, 'guess')).toBe(false);
    expect(await opens(offer, session)).toBe(true);
  });

  it('hands the admitted socket to the editor', async () => {
    adopted.length = 0;
    const offer = await started().enable();
    const { session } = await (await pair(offer, offer.token)).json();
    await opens(offer, session);

    expect(adopted).toHaveLength(1);
  });

  it('closes the door when switched off', async () => {
    const live = started();
    const offer = await live.enable();
    await live.disable();

    await expect(pair(offer, offer.token)).rejects.toThrow();
    expect(live.offer()).toBeNull();
  });

  it('refuses when no LAN address exists', async () => {
    server = phoneServer({ pairing: new Pairing(), adopt: () => undefined, address: () => null });

    await expect(server.enable()).rejects.toThrow(/network/);
  });
});
