import { FrameType, decodeFrame, emptyFrame, encodeFrame, jsonFrame, jsonOf, type Frame, type ResHead } from '../../share-protocol/src/frame';
import { ANSWER_MS, ATTEMPT_MS, CHANNEL_LABEL, CHUNK_BYTES, P2pPath, Side, bindProof, fingerprintOf, proofMatches, type OfferReply, type PeerConfig, type PeerHelloBody } from '../../share-protocol/src/p2p';
import { MAX_MESSAGE_BYTES } from '../../share-protocol/src/limits';
import { Reassembler, splitMessage } from '../../share-protocol/src/p2p-wire';

export type RtcChannel = {
  binaryType: string;
  readyState: string;
  onopen: (() => void) | null;
  onclose: (() => void) | null;
  onmessage: ((event: { data: ArrayBuffer }) => void) | null;
  send: (part: Uint8Array) => void;
  close: () => void;
};

export type RtcPeer = {
  iceGatheringState: string;
  localDescription: RTCSessionDescriptionInit | null;
  onicegatheringstatechange: (() => void) | null;
  createDataChannel: (label: string) => RtcChannel;
  createOffer: () => Promise<RTCSessionDescriptionInit>;
  setLocalDescription: (description: RTCSessionDescriptionInit) => Promise<void>;
  setRemoteDescription: (description: RTCSessionDescriptionInit) => Promise<void>;
  close: () => void;
};

export type LinkReply = { status: number; headers: Record<string, string>; body: Uint8Array };

export type Link = {
  get: (path: string, headers: Record<string, string>) => Promise<LinkReply>;
  close: () => void;
  onClose: (listener: () => void) => void;
};

export type LinkDeps = {
  rtc: (stun: readonly string[]) => RtcPeer;
  fetch: typeof fetch;
  attemptMs?: number;
  gatherMs?: number;
};

type Waiting = { head: ResHead | null; parts: Uint8Array[]; settle: (reply: LinkReply | Error) => void };

export const UNAVAILABLE = 'unavailable';
const GATHER_MS = 1500;
const SIGNAL_MS = ANSWER_MS + GATHER_MS;
const MAX_OPEN = 64;
const REQUEST_MS = 30_000;
const FIRST_STREAM = 1;
const JSON_HEADERS = { 'content-type': 'application/json' };

const joined = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  parts.reduce((at, part) => (out.set(part, at), at + part.length), 0);

  return out;
};

function timeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), ms);
    promise.then(
      (value) => (clearTimeout(timer), resolve(value)),
      (failure) => (clearTimeout(timer), reject(failure))
    );
  });
}

const gathered = (peer: RtcPeer, ms: number): Promise<void> =>
  new Promise((resolve) => {
    if (peer.iceGatheringState === 'complete') {
      resolve();
      return;
    }
    setTimeout(resolve, ms);
    peer.onicegatheringstatechange = () => peer.iceGatheringState === 'complete' && resolve();
  });

async function negotiate(deps: LinkDeps, peer: RtcPeer): Promise<{ reply: OfferReply; visitorFp: string; hostFp: string }> {
  await peer.setLocalDescription(await peer.createOffer());
  await gathered(peer, deps.gatherMs ?? GATHER_MS);
  const sdp = peer.localDescription?.sdp ?? '';
  const visitorFp = fingerprintOf(sdp);
  if (!visitorFp) {
    throw new Error('offer has no fingerprint');
  }
  const response = await deps.fetch(P2pPath.Offer, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ sdp }), credentials: 'same-origin' });
  if (!response.ok) {
    throw new Error(`offer refused ${response.status}`);
  }
  const reply = (await response.json()) as OfferReply;
  const hostFp = fingerprintOf(reply.sdp ?? '');
  if (!hostFp) {
    throw new Error('answer has no fingerprint');
  }
  await peer.setRemoteDescription({ type: 'answer', sdp: reply.sdp });

  return { reply, visitorFp, hostFp };
}

export async function connect(deps: LinkDeps): Promise<Link> {
  const configured = await deps.fetch(P2pPath.Config, { credentials: 'same-origin' });
  const config = configured.ok ? ((await configured.json()) as PeerConfig) : null;
  if (!config?.enabled) {
    throw new Error(UNAVAILABLE);
  }
  const peer = deps.rtc(config.stun);
  const channel = peer.createDataChannel(CHANNEL_LABEL);
  channel.binaryType = 'arraybuffer';
  try {
    return await establish(deps, peer, channel);
  } catch (failure) {
    peer.close();
    throw failure;
  }
}

async function establish(deps: LinkDeps, peer: RtcPeer, channel: RtcChannel): Promise<Link> {
  const reassembler = new Reassembler(MAX_MESSAGE_BYTES);
  const waiting = new Map<number, Waiting>();
  const closers: (() => void)[] = [];
  let closed = false;
  let next = FIRST_STREAM;
  let heard: (frame: Frame) => void = () => undefined;
  const opened = new Promise<void>((resolve) => (channel.onopen = resolve));
  const frames = (frame: Frame) => heard(frame);

  const send = (frame: Frame) => splitMessage(encodeFrame(frame), CHUNK_BYTES).forEach((part) => channel.send(part));

  const shut = () => {
    if (closed) {
      return;
    }
    closed = true;
    waiting.forEach((entry) => entry.settle(new Error('closed')));
    waiting.clear();
    closers.forEach((listener) => listener());
    peer.close();
  };

  channel.onclose = shut;
  channel.onmessage = ({ data }) => {
    const whole = reassembler.push(new Uint8Array(data));
    const frame = whole && decodeFrame(whole);
    frame && frames(frame);
  };

  const { reply, visitorFp, hostFp } = await timeout(negotiate(deps, peer), SIGNAL_MS);
  const prove = async () => {
    const hostHello = new Promise<Frame>((resolve) => (heard = (frame) => frame.type === FrameType.PeerHello && resolve(frame)));
    await opened;
    send(jsonFrame(0, FrameType.PeerHello, { peerId: reply.peerId, proof: await bindProof(reply.bindKey, Side.Visitor, reply.peerId, visitorFp, hostFp) } satisfies PeerHelloBody));
    const body = jsonOf<PeerHelloBody>(await hostHello);
    const expected = await bindProof(reply.bindKey, Side.Host, reply.peerId, visitorFp, hostFp);
    if (!body || !proofMatches(body.proof, expected)) {
      throw new Error('host proof does not match');
    }
  };
  await timeout(prove(), deps.attemptMs ?? ATTEMPT_MS);

  heard = (frame) => {
    const entry = waiting.get(frame.streamId);
    if (!entry) {
      return;
    }
    if (frame.type === FrameType.ResHead) {
      entry.head = jsonOf<ResHead>(frame);
    }
    if (frame.type === FrameType.ResBody) {
      entry.parts.push(frame.payload);
    }
    if (frame.type === FrameType.Error) {
      entry.settle(new Error(jsonOf<{ message: string }>(frame)?.message ?? 'error'));
    }
    if (frame.type === FrameType.ResEnd) {
      entry.settle(entry.head ? { status: entry.head.status, headers: entry.head.headers, body: joined(entry.parts) } : new Error('no head'));
    }
  };

  return {
    get: (path, headers) =>
      new Promise<LinkReply>((resolve, reject) => {
        if (closed) {
          reject(new Error('closed'));
          return;
        }
        if (waiting.size >= MAX_OPEN) {
          reject(new Error('too many requests'));
          return;
        }
        const id = next++;
        const timer = setTimeout(() => settle(new Error('timed out')), REQUEST_MS);
        const settle = (result: LinkReply | Error) => {
          clearTimeout(timer);
          waiting.delete(id);
          result instanceof Error ? reject(result) : resolve(result);
        };
        waiting.set(id, { head: null, parts: [], settle });
        send(jsonFrame(id, FrameType.ReqHead, { method: 'GET', path, headers }));
        send(emptyFrame(id, FrameType.ReqEnd));
      }),
    close: shut,
    onClose: (listener) => void closers.push(listener)
  };
}
