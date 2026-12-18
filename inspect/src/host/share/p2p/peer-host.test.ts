import { afterEach, describe, expect, it, vi } from 'vitest';
import { FrameType, decodeFrame, encodeFrame, jsonFrame, jsonOf, textFrame, type Frame, type VisitorInfo } from '../../../../../packages/share-protocol/src/frame';
import { CHUNK_BYTES, HELLO_MS, HIGH_WATER_BYTES, MAX_PEERS, Side, bindProof, type PeerEndBody, type PeerHelloBody, type PeerOfferBody } from '../../../../../packages/share-protocol/src/p2p';
import { Reassembler, splitMessage } from '../../../../../packages/share-protocol/src/p2p-wire';
import { BIND_KEY, FakeChannel, HOST_FP, VISITOR_FP, ada, fakeRuntime, hello, sdpOf } from './fakes';
import { peerHost, type HostPeer, type PeerHost } from './peer-host';
import type { AcceptedPeer, PeerChannel, PeerRuntime } from './runtime';

const offerBody = (over: Partial<PeerOfferBody> = {}): PeerOfferBody => ({ peerId: 'peer-1', visitor: ada, sdp: sdpOf(VISITOR_FP), fp: VISITOR_FP, bindKey: BIND_KEY, expMs: Date.now() + 3_600_000, stun: ['stun:s.test:3478'], ...over });

const realSetTimeout = setTimeout;

const settle = () => new Promise((resolve) => realSetTimeout(resolve, 30));

function rig(over: Parameters<typeof fakeRuntime>[0] = {}) {
  const { runtime, made } = fakeRuntime(over);
  const joined: HostPeer[] = [];
  const left: { peer: HostPeer; reason: string }[] = [];
  const frames: { peer: HostPeer; frame: Frame }[] = [];
  const told: PeerEndBody[] = [];
  const host: PeerHost = peerHost({ runtime, onJoin: (peer) => joined.push(peer), onLeave: (peer, reason) => left.push({ peer, reason }), onFrame: (peer, frame) => frames.push({ peer, frame }), tell: (end) => told.push(end) });

  return { host, made, joined, left, frames, told };
}

async function joined(over: Parameters<typeof fakeRuntime>[0] = {}, body: Partial<PeerOfferBody> = {}) {
  const r = rig(over);
  await r.host.offer(offerBody(body));
  const fake = r.made[0];
  fake.channel.receive(await hello(body.peerId ?? 'peer-1'));
  await settle();

  return { ...r, fake };
}

const fakeClock = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });

afterEach(() => vi.useRealTimers());

describe('answering an offer', () => {
  it('answers with the sdp the runtime made and nothing else of the peer', async () => {
    const { host } = rig();

    const answer = await host.offer(offerBody());

    expect(answer).toEqual({ peerId: 'peer-1', sdp: sdpOf(HOST_FP), fp: HOST_FP });
  });

  it('declines a description that is not one data channel with a sha-256 fingerprint', async () => {
    const { host, made } = rig();

    expect(await host.offer(offerBody({ sdp: 'nonsense' }))).toEqual({ peerId: 'peer-1', reason: 'one data channel section only' });
    expect(made).toEqual([]);
  });

  it('declines an offer whose fingerprint is not the one in its description', async () => {
    const { host, made } = rig();

    expect(await host.offer(offerBody({ fp: 'de:ad:be:ef' }))).toEqual({ peerId: 'peer-1', reason: 'fingerprint mismatch' });
    expect(made).toEqual([]);
  });

  it('declines an offer already expired', async () => {
    const { host } = rig();

    expect(await host.offer(offerBody({ expMs: Date.now() - 1 }))).toEqual({ peerId: 'peer-1', reason: 'grant expired' });
  });

  it('declines past the peer cap and frees the seat when one leaves', async () => {
    const { host, made } = rig();
    for (let i = 0; i < MAX_PEERS; i++) {
      await host.offer(offerBody({ peerId: `peer-${i}` }));
    }

    expect(await host.offer(offerBody({ peerId: 'one-more' }))).toEqual({ peerId: 'one-more', reason: 'too many connections' });
    host.end('peer-0', 'closed');
    expect((await host.offer(offerBody({ peerId: 'fits-now' }))).sdp).toBeDefined();
    expect(made[0].closed()).toBe(true);
  });

  it('declines when the runtime cannot connect, without throwing', async () => {
    const { host } = rig({ fail: true });

    expect(await host.offer(offerBody())).toEqual({ peerId: 'peer-1', reason: 'could not connect' });
  });
});

describe('the hello that pins the peer', () => {
  it('lets the peer in on the right proof, and proves itself back', async () => {
    const { joined: seen, fake } = await joined();

    expect(seen.map((peer) => peer.visitor)).toEqual([ada]);
    const reply = fake.channel.frames()[0];
    expect(reply.type).toBe(FrameType.PeerHello);
    expect(jsonOf<PeerHelloBody>(reply)).toEqual({ peerId: 'peer-1', proof: await bindProof(BIND_KEY, Side.Host, 'peer-1', VISITOR_FP, HOST_FP) });
  });

  it('closes a peer that proves with the wrong key', async () => {
    const r = rig();
    await r.host.offer(offerBody());
    r.made[0].channel.receive(await hello('peer-1', Side.Visitor, 'z'.repeat(43)));
    await settle();

    expect(r.joined).toEqual([]);
    expect(r.made[0].channel.closed).toBe(true);
    expect(r.told).toEqual([{ peerId: 'peer-1', reason: 'bad proof' }]);
  });

  it('closes a peer that sends the host proof back at the host', async () => {
    const r = rig();
    await r.host.offer(offerBody());
    r.made[0].channel.receive(await hello('peer-1', Side.Host));
    await settle();

    expect(r.joined).toEqual([]);
    expect(r.made[0].channel.closed).toBe(true);
  });

  it('closes a peer whose dtls certificate is not the one the relay attested', async () => {
    const r = rig({ remoteFp: 'de:ad:be:ef' });
    await r.host.offer(offerBody());
    r.made[0].channel.receive(await hello());
    await settle();

    expect(r.joined).toEqual([]);
    expect(r.told).toEqual([{ peerId: 'peer-1', reason: 'fingerprint mismatch' }]);
  });

  it('closes a peer that says hello for another peer id', async () => {
    const r = rig();
    await r.host.offer(offerBody());
    r.made[0].channel.receive(await hello('peer-2'));
    await settle();

    expect(r.joined).toEqual([]);
    expect(r.made[0].channel.closed).toBe(true);
  });

  it('closes a peer that sends anything before the hello', async () => {
    const r = rig();
    await r.host.offer(offerBody());
    r.made[0].channel.receive(jsonFrame(1, FrameType.ReqHead, { method: 'GET', path: '/', headers: {} }));
    await settle();

    expect(r.frames).toEqual([]);
    expect(r.made[0].channel.closed).toBe(true);
  });

  it('closes a peer that never says hello', async () => {
    fakeClock();
    const r = rig();
    await r.host.offer(offerBody());

    vi.advanceTimersByTime(HELLO_MS + 1);

    expect(r.made[0].channel.closed).toBe(true);
    expect(r.told).toEqual([{ peerId: 'peer-1', reason: 'no hello' }]);
  });

  it('keeps a peer that did say hello past the hello deadline', async () => {
    fakeClock();
    const { fake } = await joined();

    vi.advanceTimersByTime(HELLO_MS + 1);

    expect(fake.channel.closed).toBe(false);
  });
});

describe('traffic after the hello', () => {
  it('hands each frame to the host with the peer it came from, after the guard', async () => {
    const { frames, fake } = await joined();

    fake.channel.receive(jsonFrame(1, FrameType.ReqHead, { method: 'GET', path: '/a', headers: {} }));
    fake.channel.receive(jsonFrame(2, FrameType.ReqHead, { method: 'GET', path: '//evil.example', headers: {} }));
    fake.channel.receive(jsonFrame(0, FrameType.Kick, { userId: 'ada' }));

    expect(frames.map(({ peer, frame }) => [peer.id, frame.streamId, frame.type])).toEqual([['peer-1', 1, FrameType.ReqHead]]);
    expect(fake.channel.frames().filter((frame) => frame.streamId === 2).map((frame) => frame.type)).toEqual([FrameType.ResHead, FrameType.ResBody, FrameType.ResEnd]);
  });

  it('sends what the host replies, in parts no larger than the limit', async () => {
    const { joined: seen, fake } = await joined();
    const big = new Uint8Array(CHUNK_BYTES * 3);

    seen[0].send({ streamId: 4, type: FrameType.ResBody, payload: big });

    expect(fake.channel.sent.every((part) => part.length <= CHUNK_BYTES)).toBe(true);
    expect(fake.channel.frames().at(-1)?.payload.length).toBe(big.length);
  });

  it('holds the replies while the channel is full and sends them as it drains', async () => {
    const { joined: seen, fake } = await joined();
    const before = fake.channel.sent.length;
    fake.channel.held = HIGH_WATER_BYTES + 1;

    seen[0].send(textFrame(4, 'late'));
    expect(fake.channel.sent.length).toBe(before);
    fake.channel.empty();

    expect(fake.channel.sent.length).toBe(before + 1);
  });

  it('closes a peer whose queue grows past the cap', async () => {
    const { joined: seen, fake, left } = await joined();
    fake.channel.held = HIGH_WATER_BYTES + 1;

    for (let i = 0; i < 40; i++) {
      seen[0].send({ streamId: 4, type: FrameType.ResBody, payload: new Uint8Array(1024 * 1024) });
    }

    expect(fake.channel.closed).toBe(true);
    expect(left.map((entry) => entry.reason)).toEqual(['peer too slow']);
  });

  it('closes a peer that sends one message past the cap', async () => {
    const { fake } = await joined();

    fake.channel.receive({ streamId: 3, type: FrameType.WsBinary, payload: new Uint8Array(5 * 1024 * 1024) });

    expect(fake.channel.closed).toBe(true);
  });

  it('closes a peer on bytes that are not a frame', async () => {
    const { fake } = await joined();

    splitMessage(Uint8Array.of(1, 2), CHUNK_BYTES).forEach((part) => (fake.channel as unknown as { message: (p: Uint8Array) => void }).message(part));

    expect(fake.channel.closed).toBe(true);
  });
});

describe('ending a peer', () => {
  it('closes at the end of the grant and tells the relay', async () => {
    fakeClock();
    const r = rig();
    await r.host.offer(offerBody({ expMs: Date.now() + 5000 }));
    r.made[0].channel.receive(await hello());
    await settle();

    vi.advanceTimersByTime(5001);

    expect(r.made[0].channel.closed).toBe(true);
    expect(r.left.map((entry) => entry.reason)).toEqual(['grant expired']);
    expect(r.told).toEqual([{ peerId: 'peer-1', reason: 'grant expired' }]);
  });

  it('closes when the channel drops, and once', async () => {
    const { fake, left, told } = await joined();

    fake.dropped();
    fake.dropped();

    expect(left).toHaveLength(1);
    expect(told).toHaveLength(1);
  });

  it('closes every peer of a kicked user and no other', async () => {
    const r = rig();
    await r.host.offer(offerBody({ peerId: 'a1' }));
    await r.host.offer(offerBody({ peerId: 'a2' }));
    await r.host.offer(offerBody({ peerId: 'b1', visitor: { ...ada, userId: 'bob' } }));

    r.host.kick('ada');

    expect(r.made.map((fake) => fake.closed())).toEqual([true, true, false]);
  });

  it('closes what the relay says to close: one peer, or all of them', async () => {
    const r = rig();
    await r.host.offer(offerBody({ peerId: 'a1' }));
    await r.host.offer(offerBody({ peerId: 'a2' }));

    r.host.end('a1', 'closed');
    expect(r.made.map((fake) => fake.closed())).toEqual([true, false]);
    r.host.end(undefined, 'expired');

    expect(r.made.map((fake) => fake.closed())).toEqual([true, true]);
  });

  it('closes everything on closeAll, telling the host of the peers that had joined', async () => {
    const { host, left, fake } = await joined();

    host.closeAll('relay lost');

    expect(fake.channel.closed).toBe(true);
    expect(left.map((entry) => entry.reason)).toEqual(['relay lost']);
  });

  it('does not tell the relay when the relay asked', async () => {
    const r = rig();
    await r.host.offer(offerBody());

    r.host.end('peer-1', 'closed');

    expect(r.told).toEqual([]);
  });

  it('follows a role change in what the guard allows', async () => {
    const { host, fake } = await joined({}, {});
    host.setRole('ada', 'viewer');

    fake.channel.receive(jsonFrame(1, FrameType.ReqHead, { method: 'POST', path: '/a', headers: {} }));

    expect(fake.channel.frames().some((frame) => frame.streamId === 1 && jsonOf<{ status: number }>(frame)?.status === 405)).toBe(true);
    expect(host.visitors()).toEqual([{ ...ada, role: 'viewer' }]);
  });

  it('lists the visitors that said hello, not the ones still connecting', async () => {
    const r = rig();
    await r.host.offer(offerBody({ peerId: 'a1' }));

    expect(r.host.visitors()).toEqual([]);
  });
});
