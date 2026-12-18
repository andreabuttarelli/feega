import { describe, expect, it } from 'vitest';
import { FrameType, decodeFrame, emptyFrame, encodeFrame, jsonFrame, jsonOf, type Frame } from '../../share-protocol/src/frame';
import { Side, bindProof, type PeerHelloBody } from '../../share-protocol/src/p2p';
import { Reassembler, splitMessage } from '../../share-protocol/src/p2p-wire';
import { connect, type RtcChannel, type RtcPeer } from './bridge';

const VISITOR_FP = 'aa:bb';
const HOST_FP = 'cc:dd';
const KEY = 'bind-key';
const PEER = 'peer-9';
const sdpOf = (fp: string) => ['v=0', `a=fingerprint:sha-256 ${fp}`, 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', ''].join('\r\n');

type Script = { hostFp?: string; open?: boolean; answerHello?: boolean; reply?: (frame: Frame, send: (frame: Frame) => void) => void };

function fakeNetwork(script: Script = {}) {
  const sent: Frame[] = [];
  const state = { closed: false, offers: 0, answered: '' };
  const reassembler = new Reassembler(1 << 20);
  const channel: RtcChannel & { fire: (part: Uint8Array) => void } = {
    binaryType: 'arraybuffer',
    readyState: 'connecting',
    onopen: null,
    onclose: null,
    onmessage: null,
    send: (part: Uint8Array) => {
      const whole = reassembler.push(part);
      const frame = whole && decodeFrame(whole);
      frame && sent.push(frame);
      frame && respond(frame);
    },
    close: () => {
      state.closed = true;
      channel.readyState = 'closed';
      channel.onclose?.();
    },
    fire: (part) => channel.onmessage?.({ data: part.buffer.slice(part.byteOffset, part.byteOffset + part.byteLength) as ArrayBuffer })
  };
  const toVisitor = (frame: Frame) => splitMessage(encodeFrame(frame), 40).forEach(channel.fire);
  const respond = async (frame: Frame) => {
    if (frame.type === FrameType.PeerHello && script.answerHello !== false) {
      toVisitor(jsonFrame(0, FrameType.PeerHello, { peerId: PEER, proof: await bindProof(KEY, Side.Host, PEER, VISITOR_FP, script.hostFp ?? HOST_FP) } satisfies PeerHelloBody));
      return;
    }
    script.reply?.(frame, toVisitor);
  };
  const peer: RtcPeer = {
    iceGatheringState: 'new',
    localDescription: null,
    onicegatheringstatechange: null,
    createDataChannel: () => channel,
    createOffer: async () => ({ type: 'offer', sdp: sdpOf(VISITOR_FP) }),
    setLocalDescription: async (description) => {
      peer.localDescription = description as RTCSessionDescriptionInit;
      peer.iceGatheringState = 'complete';
      peer.onicegatheringstatechange?.();
    },
    setRemoteDescription: async (description) => {
      state.answered = description.sdp ?? '';
      if (script.open !== false) {
        channel.readyState = 'open';
        queueMicrotask(() => channel.onopen?.());
      }
    },
    close: () => channel.close()
  };
  const http = async (url: string, init?: RequestInit) => {
    if (url.endsWith('/config')) {
      return Response.json({ enabled: true, stun: ['stun:s.test:3478'] });
    }
    state.offers++;
    return Response.json({ peerId: PEER, bindKey: KEY, sdp: sdpOf(script.hostFp ?? HOST_FP), expMs: Date.now() + 60_000 });
  };
  return { peer, channel, sent, state, http, toVisitor, build: () => peer };
}

const deps = (net: ReturnType<typeof fakeNetwork>, over: Partial<Parameters<typeof connect>[0]> = {}) => ({ rtc: net.build, fetch: net.http as unknown as typeof fetch, attemptMs: 500, ...over });

const ok = (frame: Frame, send: (frame: Frame) => void) => {
  if (frame.type === FrameType.ReqEnd) {
    send(jsonFrame(frame.streamId, FrameType.ResHead, { status: 200, headers: { 'content-type': 'text/plain' } }));
    send({ streamId: frame.streamId, type: FrameType.ResBody, payload: new TextEncoder().encode('hel') });
    send({ streamId: frame.streamId, type: FrameType.ResBody, payload: new TextEncoder().encode('lo') });
    send(emptyFrame(frame.streamId, FrameType.ResEnd));
  }
};

describe('the visitor side of a direct connection', () => {
  it('offers, applies the host answer and proves it holds the relay key', async () => {
    const net = fakeNetwork({ reply: ok });

    const link = await connect(deps(net));

    expect(net.state.offers).toBe(1);
    expect(net.state.answered).toBe(sdpOf(HOST_FP));
    const hello = net.sent.find((frame) => frame.type === FrameType.PeerHello)!;
    expect(jsonOf<PeerHelloBody>(hello)).toEqual({ peerId: PEER, proof: await bindProof(KEY, Side.Visitor, PEER, VISITOR_FP, HOST_FP) });
    link.close();
  });

  it('fetches a path through the channel and joins the body parts', async () => {
    const net = fakeNetwork({ reply: ok });
    const link = await connect(deps(net));

    const reply = await link.get('/app.js', { accept: '*/*' });

    expect(reply.status).toBe(200);
    expect(reply.headers['content-type']).toBe('text/plain');
    expect(new TextDecoder().decode(reply.body)).toBe('hello');
    const head = net.sent.find((frame) => frame.type === FrameType.ReqHead)!;
    expect(jsonOf(head)).toEqual({ method: 'GET', path: '/app.js', headers: { accept: '*/*' } });
  });

  it('keeps simultaneous requests apart', async () => {
    const net = fakeNetwork({ reply: ok });
    const link = await connect(deps(net));

    const both = await Promise.all([link.get('/a', {}), link.get('/b', {})]);

    expect(both.map((reply) => reply.status)).toEqual([200, 200]);
    const ids = net.sent.filter((frame) => frame.type === FrameType.ReqHead).map((frame) => frame.streamId);
    expect(new Set(ids).size).toBe(2);
  });

  it('fails a request the host answers with an error', async () => {
    const net = fakeNetwork({ reply: (frame, send) => frame.type === FrameType.ReqEnd && send(jsonFrame(frame.streamId, FrameType.Error, { message: 'nope' })) });
    const link = await connect(deps(net));

    await expect(link.get('/x', {})).rejects.toThrow('nope');
  });

  it('refuses a host that cannot prove the key, so a swapped peer is never trusted', async () => {
    const net = fakeNetwork();
    const impostor = { ...net, http: async (url: string) => (url.endsWith('/config') ? Response.json({ enabled: true, stun: [] }) : Response.json({ peerId: PEER, bindKey: 'another-key', sdp: sdpOf(HOST_FP), expMs: Date.now() + 60_000 })) };

    await expect(connect(deps(net, { fetch: impostor.http as unknown as typeof fetch }))).rejects.toThrow('host proof');
    expect(net.state.closed).toBe(true);
  });

  it('gives up when the channel never opens within the attempt budget', async () => {
    const net = fakeNetwork({ open: false });

    await expect(connect(deps(net, { attemptMs: 60 }))).rejects.toThrow('timed out');
    expect(net.state.closed).toBe(true);
  });

  it('gives up when the host never answers the hello', async () => {
    const net = fakeNetwork({ answerHello: false });

    await expect(connect(deps(net, { attemptMs: 60 }))).rejects.toThrow('timed out');
  });

  it('offers what it has gathered when candidate gathering drags on', async () => {
    const net = fakeNetwork({ reply: ok });
    net.peer.setLocalDescription = async (description) => {
      net.peer.localDescription = description as RTCSessionDescriptionInit;
    };

    const link = await connect(deps(net, { attemptMs: 2000, gatherMs: 30 }));

    expect(net.state.offers).toBe(1);
    link.close();
  });

  it('does not try when the relay says the host takes no direct connections', async () => {
    const net = fakeNetwork();
    const off = async () => Response.json({ enabled: false, stun: [] });

    await expect(connect(deps(net, { fetch: off as unknown as typeof fetch }))).rejects.toThrow('unavailable');
    expect(net.state.offers).toBe(0);
  });

  it('does not use an answer whose fingerprint is not the one the offer reply carried', async () => {
    const net = fakeNetwork();
    const bad = async (url: string) => (url.endsWith('/config') ? Response.json({ enabled: true, stun: [] }) : Response.json({ peerId: PEER, bindKey: KEY, sdp: 'garbage', expMs: Date.now() + 60_000 }));

    await expect(connect(deps(net, { fetch: bad as unknown as typeof fetch }))).rejects.toThrow('answer');
  });

  it('fails what is waiting and tells the owner when the channel closes', async () => {
    const net = fakeNetwork({ reply: () => undefined });
    const link = await connect(deps(net));
    let closed = false;
    link.onClose(() => (closed = true));

    const waiting = link.get('/slow', {});
    net.channel.close();

    await expect(waiting).rejects.toThrow('closed');
    expect(closed).toBe(true);
  });

  it('refuses a new request once closed', async () => {
    const net = fakeNetwork({ reply: ok });
    const link = await connect(deps(net));

    link.close();

    await expect(link.get('/late', {})).rejects.toThrow('closed');
  });
});
