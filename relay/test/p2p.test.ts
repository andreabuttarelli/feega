import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { FrameType, emptyFrame, jsonFrame, jsonOf } from '../../packages/share-protocol/src/frame';
import { DEFAULT_STUN, Outcome, P2pPath, type OfferReply, type PeerEndBody, type PeerOfferBody, type PeerReportBody } from '../../packages/share-protocol/src/p2p';
import { HOUR_S, ORIGIN, connectHost, connectVisitor, cookieFor, freshSid, nowS, sessionStub, tokenFor, visit, visitorUrl, type Peer } from './harness';
import { MAX_PEERS_PER_USER } from '../src/limits';

const FP = 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
const HOST_FP = '99:88:77:66:55:44:33:22:11:00:FF:EE:DD:CC:BB:AA:99:88:77:66:55:44:33:22:11:00:FF:EE:DD:CC:BB:AA';
const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_TOO_MANY = 429;
const HTTP_NOT_IMPLEMENTED = 501;
const HTTP_UNAVAILABLE = 503;
const HTTP_GATEWAY_TIMEOUT = 504;

const sdpOf = (fp = FP) => ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', `a=fingerprint:sha-256 ${fp}`, 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'a=setup:actpass', 'a=sctp-port:5000', ''].join('\r\n');

const sameOrigin = (sid: string) => `http://${sid}.${ORIGIN}`;

type Over = Parameters<typeof cookieFor>[1];

async function post(sid: string, path: P2pPath, body: unknown, over: Over = {}, headers: Record<string, string> = {}) {
  return exports.default.fetch(visitorUrl(sid, path), { method: 'POST', redirect: 'manual', headers: { cookie: await cookieFor(sid, over), origin: sameOrigin(sid), 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

const offer = (sid: string, over: Over = {}, sdp: unknown = sdpOf()) => post(sid, P2pPath.Offer, { sdp }, over);

const config = async (sid: string, over: Over = {}) => visit(sid, P2pPath.Config, over);

async function capableHost(sid: string): Promise<Peer> {
  const host = await connectHost(sid);
  host.send(emptyFrame(0, FrameType.PeerCaps));
  await expect.poll(async () => (await (await config(sid)).json<{ enabled: boolean }>()).enabled).toBe(true);
  return host;
}

const offered = async (host: Peer) => jsonOf<PeerOfferBody>(await host.next((frame) => frame.type === FrameType.PeerOffer))!;

const answerWith = (host: Peer, peerId: string, sdp = sdpOf(HOST_FP)) => host.sendJson(0, FrameType.PeerAnswer, { peerId, sdp, fp: 'ignored' });

function autoAnswer(host: Peer) {
  void (async () => {
    for (;;) {
      const body = await offered(host).catch(() => null);
      if (!body) {
        return;
      }
      answerWith(host, body.peerId);
    }
  })();
}

describe('p2p config', () => {
  it('needs the visitor cookie', async () => {
    const sid = freshSid();

    const response = await exports.default.fetch(visitorUrl(sid, P2pPath.Config), { redirect: 'manual' });

    expect(response.status).toBe(HTTP_UNAUTHORIZED);
  });

  it('says off while the host has not announced p2p, then on with the stun list', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    expect(await (await config(sid)).json()).toEqual({ enabled: false, stun: [...DEFAULT_STUN] });

    host.send(emptyFrame(0, FrameType.PeerCaps));

    await expect.poll(async () => (await (await config(sid)).json<{ enabled: boolean }>()).enabled).toBe(true);
  });

  it('says off when the host is gone', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);

    host.socket.close(1000);

    await expect.poll(async () => (await (await config(sid)).json<{ enabled: boolean }>()).enabled).toBe(false);
  });
});

describe('p2p offer authorization', () => {
  it('refuses a visitor without a cookie, with a cookie of another session, and an expired one', async () => {
    const sid = freshSid();
    await capableHost(sid);
    const bare = await exports.default.fetch(visitorUrl(sid, P2pPath.Offer), { method: 'POST', headers: { origin: sameOrigin(sid) }, body: JSON.stringify({ sdp: sdpOf() }) });
    const other = await exports.default.fetch(visitorUrl(sid, P2pPath.Offer), { method: 'POST', headers: { origin: sameOrigin(sid), cookie: await cookieFor(freshSid()) }, body: JSON.stringify({ sdp: sdpOf() }) });
    const expired = await exports.default.fetch(visitorUrl(sid, P2pPath.Offer), { method: 'POST', headers: { origin: sameOrigin(sid), cookie: await cookieFor(sid, { exp: nowS() - 5 }) }, body: '{}' });

    expect(bare.status).toBe(HTTP_UNAUTHORIZED);
    expect(other.status).toBe(HTTP_UNAUTHORIZED);
    expect(expired.status).toBe(HTTP_UNAUTHORIZED);
  });

  it('refuses a page that is not the session own origin, and a request without an origin', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const from = (origin?: string) => post(sid, P2pPath.Offer, { sdp: sdpOf() }, {}, origin ? { origin } : { origin: '' });

    expect((await from('https://evil.example')).status).toBe(HTTP_FORBIDDEN);
    expect((await from(`http://${freshSid()}.${ORIGIN}`)).status).toBe(HTTP_FORBIDDEN);
    expect((await from()).status).toBe(HTTP_FORBIDDEN);
    expect(host.frames.filter((frame) => frame.type === FrameType.PeerOffer)).toEqual([]);
  });

  it('answers 405 to anything but a post', async () => {
    const sid = freshSid();
    await capableHost(sid);

    expect((await visit(sid, P2pPath.Offer)).status).toBe(405);
  });

  it('never wakes the host for a removed user, and says why', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    host.sendJson(0, FrameType.Kick, { userId: 'mallory' });
    await settle();

    expect((await offer(sid, { sub: 'mallory' })).status).toBe(HTTP_FORBIDDEN);
    expect(host.frames.filter((frame) => frame.type === FrameType.PeerOffer)).toEqual([]);
  });

  it('refuses a guest when the host closed the session to guests', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    host.sendJson(0, FrameType.Kick, { userId: 'guest:x' });
    await settle();

    expect((await offer(sid, { sub: 'guest:y', guest: true })).status).toBe(HTTP_FORBIDDEN);
  });

  it('says 503 when the host is offline and 501 when it never announced p2p', async () => {
    const offline = freshSid();
    const old = freshSid();
    await connectHost(old);

    expect((await offer(offline)).status).toBe(HTTP_UNAVAILABLE);
    expect((await offer(old)).status).toBe(HTTP_NOT_IMPLEMENTED);
  });

  it('answers 410 once the session is closed', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    host.send(emptyFrame(0, FrameType.Close));
    await settle();

    expect((await offer(sid)).status).toBe(410);
  });

  it('lets a viewer offer: viewers read, and a data channel is a read', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    autoAnswer(host);

    expect((await offer(sid, { role: 'viewer' })).status).toBe(HTTP_OK);
  });
});

describe('p2p offer validation', () => {
  it('turns away a description that is not one small data channel with a sha-256 fingerprint', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const audio = `${sdpOf()}m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n`;
    const noPrint = sdpOf().replace(/a=fingerprint.*\r\n/, '');
    const huge = `${sdpOf()}a=x:${'0'.repeat(20_000)}`;

    for (const sdp of [audio, noPrint, huge, 42, null]) {
      expect((await offer(sid, { sub: 'bad' }, sdp)).status).toBe(HTTP_BAD_REQUEST);
    }
    expect((await post(sid, P2pPath.Offer, 'not json', { sub: 'bad' })).status).toBe(HTTP_BAD_REQUEST);
    expect(host.frames.filter((frame) => frame.type === FrameType.PeerOffer)).toEqual([]);
  });

  it('answers 429 to a visitor offering faster than the bucket refills, only that visitor', async () => {
    const sid = freshSid();
    await capableHost(sid);
    const statuses: number[] = [];

    for (let i = 0; i < 12; i++) {
      statuses.push((await offer(sid, { sub: 'greedy' }, 'x')).status);
    }

    expect(statuses.at(-1)).toBe(HTTP_TOO_MANY);
    expect((await offer(sid, { sub: 'calm' }, 'x')).status).toBe(HTTP_BAD_REQUEST);
  });

  it('caps the open connections of one user', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    autoAnswer(host);

    for (let i = 0; i < MAX_PEERS_PER_USER; i++) {
      expect((await offer(sid, { sub: 'busy' })).status).toBe(HTTP_OK);
    }

    expect((await offer(sid, { sub: 'busy' })).status).toBe(HTTP_TOO_MANY);
    expect((await offer(sid, { sub: 'other' })).status).toBe(HTTP_OK);
  });
});

describe('p2p signaling', () => {
  it('hands the host the identity the token proves, not what the visitor wrote', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const expSeconds = nowS() + HOUR_S;
    const sent = post(sid, P2pPath.Offer, { sdp: sdpOf(), visitor: { userId: 'host-1', role: 'editor' }, role: 'editor', bindKey: 'mine' }, { sub: 'ada', role: 'viewer', name: 'Ada', exp: expSeconds });

    const body = await offered(host);

    expect(body.visitor).toMatchObject({ userId: 'ada', name: 'Ada', role: 'viewer' });
    expect(body.fp).toBe(FP.toLowerCase());
    expect(body.sdp).toBe(sdpOf());
    expect(body.bindKey).not.toBe('mine');
    expect(body.bindKey.length).toBeGreaterThanOrEqual(43);
    expect(body.peerId).toMatch(/^[A-Za-z0-9_-]{22,}$/);
    expect(body.stun).toEqual([...DEFAULT_STUN]);
    expect(body.expMs).toBeLessThanOrEqual(expSeconds * 1000);
    answerWith(host, body.peerId);
    expect((await sent).status).toBe(HTTP_OK);
  });

  it('uses the role the host gave over the one in the cookie', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    host.sendJson(0, FrameType.Role, { userId: 'ada', role: 'editor' });
    await settle();
    const sent = offer(sid, { sub: 'ada', role: 'viewer' });

    const body = await offered(host);
    answerWith(host, body.peerId);
    await sent;

    expect(body.visitor.role).toBe('editor');
  });

  it('carries the answer and the key back to the visitor', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const sent = offer(sid);

    const body = await offered(host);
    answerWith(host, body.peerId);
    const reply = await (await sent).json<OfferReply>();

    expect(reply).toEqual({ peerId: body.peerId, bindKey: body.bindKey, sdp: sdpOf(HOST_FP), expMs: body.expMs });
  });

  it('gives each offer its own id and key', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    autoAnswer(host);

    const [a, b] = await Promise.all([offer(sid, { sub: 'ada' }), offer(sid, { sub: 'bob' })]);
    const [one, two] = [await a.json<OfferReply>(), await b.json<OfferReply>()];

    expect(one.peerId).not.toBe(two.peerId);
    expect(one.bindKey).not.toBe(two.bindKey);
  });

  it('takes an answer once, for a pending offer, from the host socket only', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const sent = offer(sid);
    const body = await offered(host);

    answerWith(host, 'unknown-peer-id-0000000000');
    answerWith(host, body.peerId, sdpOf(HOST_FP));
    answerWith(host, body.peerId, sdpOf(FP));
    const reply = await (await sent).json<OfferReply>();

    expect(reply.sdp).toBe(sdpOf(HOST_FP));
  });

  it('does not take an answer from a visitor socket', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const visitorSocket = await connectVisitor(sid, '/feega-host', { sub: 'ada' });
    const sent = offer(sid, { sub: 'ada' });
    const body = await offered(host);

    visitorSocket.send(jsonFrame(0, FrameType.PeerAnswer, { peerId: body.peerId, sdp: sdpOf(FP) }));

    expect((await sent).status).toBe(HTTP_GATEWAY_TIMEOUT);
  });

  it('refuses an answer that is not one data channel with a single fingerprint', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const sent = offer(sid);
    const body = await offered(host);

    answerWith(host, body.peerId, `${sdpOf(HOST_FP)}a=fingerprint:sha-256 ${FP}\r\n`);

    expect((await sent).status).toBe(502);
  });

  it('tells the visitor when the host declines, and why', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const sent = offer(sid);
    const body = await offered(host);

    host.sendJson(0, FrameType.PeerAnswer, { peerId: body.peerId, reason: 'too many connections' });
    const response = await sent;

    expect(response.status).toBe(409);
    expect(await response.text()).toBe('the host declined: too many connections');
  });

  it('answers 504 when the host never answers', async () => {
    const sid = freshSid();
    await capableHost(sid);

    expect((await offer(sid)).status).toBe(HTTP_GATEWAY_TIMEOUT);
  });

  it('answers 503 to an offer waiting when the host leaves', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const sent = offer(sid);
    await offered(host);

    host.socket.close(1000);

    expect((await sent).status).toBe(HTTP_UNAVAILABLE);
  });
});

describe('p2p connections end', () => {
  const grant = async (sid: string, host: Peer, over: Over = {}) => {
    const sent = offer(sid, over);
    const body = await offered(host);
    answerWith(host, body.peerId);
    await sent;
    return body;
  };

  const ended = async (host: Peer) => jsonOf<PeerEndBody>(await host.next((frame) => frame.type === FrameType.PeerEnd))!;

  it('tells the host to close every connection when the session is closed from the web app', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    await grant(sid, host);

    await exports.default.fetch('http://127.0.0.1:8787/close', { method: 'POST', headers: { authorization: `Bearer ${await tokenFor(sid, { role: 'host' })}` } });

    expect(await ended(host)).toEqual({ reason: 'closed' });
  });

  it('tells the host to close every connection at the session expiry', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    await grant(sid, host);
    await runInDurableObject(sessionStub(sid), async (_instance, state) => state.storage.put('expMs', Date.now() - 1));

    await runDurableObjectAlarm(sessionStub(sid));

    expect(await ended(host)).toEqual({ reason: 'expired' });
  });

  it('counts a connected peer as presence: the idle clock stays off when the last socket leaves', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    await grant(sid, host, { sub: 'ada' });
    const bob = await connectVisitor(sid, '/feega-host', { sub: 'bob' });

    bob.socket.close(1000);

    await settle();
    expect(await runInDurableObject(sessionStub(sid), async (_instance, state) => state.storage.get('emptySince'))).toBeUndefined();
  });

  it('starts the idle clock again when the host reports the last peer gone', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const body = await grant(sid, host);

    host.sendJson(0, FrameType.PeerEnd, { peerId: body.peerId, reason: 'closed' });

    await expect.poll(() => runInDurableObject(sessionStub(sid), async (_instance, state) => typeof (await state.storage.get('emptySince')))).toBe('number');
  });

  it('frees the seat of a peer the host closed', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    const bodies = [];
    for (let i = 0; i < MAX_PEERS_PER_USER; i++) {
      bodies.push(await grant(sid, host, { sub: 'busy' }));
    }
    host.sendJson(0, FrameType.PeerEnd, { peerId: bodies[0].peerId, reason: 'closed' });
    await settle();
    autoAnswer(host);

    expect((await offer(sid, { sub: 'busy' })).status).toBe(HTTP_OK);
  });

  it('forgets the peers of a kicked user', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    await grant(sid, host, { sub: 'mallory' });

    host.sendJson(0, FrameType.Kick, { userId: 'mallory' });

    await expect.poll(() => runInDurableObject(sessionStub(sid), async (_instance, state) => JSON.stringify((await state.storage.get('peers')) ?? {}))).toBe('{}');
  });
});

describe('p2p report', () => {
  it('passes an anonymous outcome to the host and nothing else', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);

    const response = await post(sid, P2pPath.Report, { outcome: Outcome.Fallback, ip: '1.2.3.4', userId: 'ada' }, { sub: 'ada' });

    expect(response.status).toBe(204);
    const frame = await host.next((each) => each.type === FrameType.PeerReport);
    expect(jsonOf<PeerReportBody>(frame)).toEqual({ outcome: Outcome.Fallback });
  });

  it('refuses an outcome it does not know, a stranger and a removed user', async () => {
    const sid = freshSid();
    const host = await capableHost(sid);
    host.sendJson(0, FrameType.Kick, { userId: 'mallory' });

    expect((await post(sid, P2pPath.Report, { outcome: 'maybe' })).status).toBe(HTTP_BAD_REQUEST);
    expect((await exports.default.fetch(visitorUrl(sid, P2pPath.Report), { method: 'POST', headers: { origin: sameOrigin(sid) }, body: '{}' })).status).toBe(HTTP_UNAUTHORIZED);
    await expect.poll(async () => (await post(sid, P2pPath.Report, { outcome: Outcome.P2p }, { sub: 'mallory' })).status).toBe(HTTP_FORBIDDEN);
  });
});
