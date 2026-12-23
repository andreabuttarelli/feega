import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { HOST_VISIT_COOKIE } from '../../../../packages/share-protocol/src/visitor';
import { Audience, verifyToken, TokenCheck } from './token';
import { RelayView, relayViewOf } from './relay-probe';

const SID = 'abcdefghij';
const SECRET = 'relay-secret';
const NOW = new Date('2026-12-23T16:40:00Z');

let server: Server | null = null;

const relay = async (answer: (request: IncomingMessage, response: ServerResponse) => void): Promise<string> => {
  server = createServer(answer);
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));

  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

const probe = (origin: string) => relayViewOf({ sid: SID, origin, secret: SECRET, now: NOW, fetch });

afterEach(() => new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve())));

describe('what the relay says about a share session', () => {
  it('is closed when the relay sends a page visit back to the session page of the web app', async () => {
    const origin = await relay((_request, response) => void response.writeHead(302, { location: `https://oh.feega.app/s/${SID}` }).end());

    expect(await probe(origin)).toBe(RelayView.Closed);
  });

  it('answers when the relay hands the request to the host, whatever the host says', async () => {
    const origin = await relay((_request, response) => void response.writeHead(404).end('nothing here'));

    expect(await probe(origin)).toBe(RelayView.Answering);
  });

  it('says the host is missing, not closed, when the relay refuses with 503 or sends the offline page', async () => {
    const busy = await relay((_request, response) => void response.writeHead(503).end('the host is offline'));
    expect(await probe(busy)).toBe(RelayView.HostMissing);

    await new Promise<void>((resolve) => server!.close(() => resolve()));
    const offline = await relay((_request, response) => void response.writeHead(302, { location: `https://oh.feega.app/s/${SID}?offline=1` }).end());
    expect(await probe(offline)).toBe(RelayView.HostMissing);
  });

  it('is unreachable when nothing answers, so a silent relay never makes anyone reshare', async () => {
    const origin = await relay((_request, response) => void response.destroy());

    expect(await probe(origin)).toBe(RelayView.Unreachable);
  });

  it('asks as a viewer with a short signed visitor cookie for this session, and does not follow the redirect', async () => {
    const seen: { cookie?: string; method?: string }[] = [];
    const origin = await relay((request, response) => (seen.push({ cookie: request.headers.cookie, method: request.method }), void response.writeHead(302, { location: `https://oh.feega.app/s/${SID}` }).end()));

    await probe(origin);

    const token = seen[0].cookie?.replace(`${HOST_VISIT_COOKIE}=`, '') ?? '';
    const verdict = await verifyToken(token, SECRET, NOW.getTime());
    expect(seen).toHaveLength(1);
    expect(seen[0].method).toBe('GET');
    expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { sid: SID, role: 'viewer', aud: Audience.Visitor } });
  });
});
