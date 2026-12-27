import { FrameType, decodeFrame, encodeFrame, jsonFrame, jsonOf, type Frame, type VisitorInfo, type VisitorRole } from '../../../../../packages/share-protocol/src/frame';
import { CHUNK_BYTES, HELLO_MS, HIGH_WATER_BYTES, MAX_PEERS, MAX_QUEUED_BYTES, Side, bindProof, proofMatches, sdpCheck, type PeerAnswerBody, type PeerEndBody, type PeerHelloBody, type PeerOfferBody } from '../../../../../packages/share-protocol/src/p2p';
import { MAX_MESSAGE_BYTES } from '../../../../../packages/share-protocol/src/limits';
import { Reassembler, splitMessage } from '../../../../../packages/share-protocol/src/p2p-wire';
import { peerGuard, type PeerGuard } from './peer-guard';
import type { AcceptedPeer, PeerChannel, PeerRuntime } from './runtime';

export type HostPeer = { readonly id: string; readonly visitor: VisitorInfo; send: (frame: Frame) => void; waiting: () => number };

export type PeerHostDeps = {
  runtime: PeerRuntime;
  onJoin: (peer: HostPeer) => void;
  onLeave: (peer: HostPeer, reason: string) => void;
  onFrame: (peer: HostPeer, frame: Frame) => void;
  tell: (end: PeerEndBody) => void;
};

export type PeerHost = {
  offer: (body: PeerOfferBody) => Promise<PeerAnswerBody>;
  end: (peerId: string | undefined, reason: string) => void;
  kick: (userId: string) => void;
  setRole: (userId: string, role: VisitorRole) => void;
  closeAll: (reason: string) => void;
  visitors: () => VisitorInfo[];
};

enum Tell {
  Relay = 'relay',
  Nobody = 'nobody'
}

enum Stage {
  Hello = 'hello',
  Joined = 'joined'
}

type Entry = {
  id: string;
  body: PeerOfferBody;
  visitor: VisitorInfo;
  accepted: AcceptedPeer;
  hostFp: string;
  guard: PeerGuard;
  peer: HostPeer;
  stage: Stage;
  channel?: PeerChannel;
  queue: Uint8Array[];
  queued: number;
  timers: ReturnType<typeof setTimeout>[];
};

const REASSEMBLY_SLACK_BYTES = 64 * 1024;

const decline = (peerId: string, reason: string): PeerAnswerBody => ({ peerId, reason });

export function peerHost({ runtime, onJoin, onLeave, onFrame, tell }: PeerHostDeps): PeerHost {
  const entries = new Map<string, Entry>();

  function close(entry: Entry, reason: string, notify: Tell) {
    if (entries.get(entry.id) !== entry) {
      return;
    }
    entries.delete(entry.id);
    entry.timers.forEach(clearTimeout);
    entry.channel?.close();
    entry.accepted.close();
    entry.stage === Stage.Joined && onLeave(entry.peer, reason);
    notify === Tell.Relay && tell({ peerId: entry.id, reason });
  }

  function pump(entry: Entry) {
    while (entry.channel && entry.queue.length > 0 && entry.channel.buffered() < HIGH_WATER_BYTES) {
      const part = entry.queue.shift()!;
      entry.queued -= part.length;
      entry.channel.send(part);
    }
  }

  function send(entry: Entry, frame: Frame) {
    if (entries.get(entry.id) !== entry) {
      return;
    }
    for (const part of splitMessage(encodeFrame(frame), CHUNK_BYTES)) {
      entry.queue.push(part);
      entry.queued += part.length;
    }
    if (entry.queued > MAX_QUEUED_BYTES) {
      close(entry, 'peer too slow', Tell.Relay);
      return;
    }
    pump(entry);
  }

  async function greet(entry: Entry, frame: Frame) {
    const hello = jsonOf<PeerHelloBody>(frame);
    const { body, hostFp } = entry;
    if (frame.type !== FrameType.PeerHello || hello?.peerId !== entry.id) {
      return close(entry, 'protocol error', Tell.Relay);
    }
    if (entry.accepted.remoteFingerprint()?.toLowerCase() !== body.fp) {
      return close(entry, 'fingerprint mismatch', Tell.Relay);
    }
    const expected = await bindProof(body.bindKey, Side.Visitor, entry.id, body.fp, hostFp);
    if (typeof hello.proof !== 'string' || !proofMatches(hello.proof, expected)) {
      return close(entry, 'bad proof', Tell.Relay);
    }
    entry.timers.forEach(clearTimeout);
    entry.timers = [expiry(entry)];
    entry.stage = Stage.Joined;
    send(entry, jsonFrame(0, FrameType.PeerHello, { peerId: entry.id, proof: await bindProof(body.bindKey, Side.Host, entry.id, body.fp, hostFp) } satisfies PeerHelloBody));
    onJoin(entry.peer);
  }

  function carry(entry: Entry, frame: Frame) {
    const verdict = entry.guard.check(frame);
    verdict.toPeer.forEach((reply) => send(entry, reply));
    verdict.toHost.forEach((request) => onFrame(entry.peer, request));
    verdict.close && close(entry, verdict.close, Tell.Relay);
  }

  function attach(entry: Entry, channel: PeerChannel) {
    const reassembler = new Reassembler(MAX_MESSAGE_BYTES + REASSEMBLY_SLACK_BYTES);
    entry.channel = channel;
    channel.onDrain(() => pump(entry));
    channel.onClose(() => close(entry, 'connection lost', Tell.Relay));
    channel.onMessage((part) => {
      try {
        const whole = reassembler.push(part);
        const frame = whole && decodeFrame(whole);
        if (whole && !frame) {
          return close(entry, 'protocol error', Tell.Relay);
        }
        if (!frame || entries.get(entry.id) !== entry) {
          return;
        }
        entry.stage === Stage.Hello ? void greet(entry, frame) : carry(entry, frame);
      } catch {
        close(entry, 'protocol error', Tell.Relay);
      }
    });
  }

  const expiry = (entry: Entry) => setTimeout(() => close(entry, 'grant expired', Tell.Relay), Math.max(0, entry.body.expMs - Date.now()));

  async function offer(body: PeerOfferBody): Promise<PeerAnswerBody> {
    const verdict = sdpCheck(body.sdp);
    if (!verdict.ok) {
      return decline(body.peerId, verdict.reason);
    }
    if (verdict.fp !== body.fp?.toLowerCase()) {
      return decline(body.peerId, 'fingerprint mismatch');
    }
    if (body.expMs <= Date.now()) {
      return decline(body.peerId, 'grant expired');
    }
    if (entries.size >= MAX_PEERS || entries.has(body.peerId)) {
      return decline(body.peerId, 'too many connections');
    }
    const accepted = await runtime.accept(body.sdp, body.stun).catch(() => null);
    const answer = accepted && sdpCheck(accepted.answer);
    if (!accepted || !answer?.ok) {
      accepted?.close();
      return decline(body.peerId, 'could not connect');
    }
    register(body, accepted, answer.fp);

    return { peerId: body.peerId, sdp: accepted.answer, fp: answer.fp };
  }

  function register(body: PeerOfferBody, accepted: AcceptedPeer, hostFp: string) {
    const entry: Entry = { id: body.peerId, body, visitor: body.visitor, accepted, hostFp, guard: undefined as unknown as PeerGuard, peer: undefined as unknown as HostPeer, stage: Stage.Hello, queue: [], queued: 0, timers: [] };
    entry.guard = peerGuard(() => entry.visitor);
    entry.peer = {
      id: entry.id,
      get visitor() {
        return entry.visitor;
      },
      send: (frame) => {
        [FrameType.ResEnd, FrameType.Error, FrameType.WsClose].includes(frame.type) && entry.guard.done(frame.streamId);
        send(entry, frame);
      },
      waiting: () => entry.queued
    };
    entries.set(entry.id, entry);
    entry.timers.push(setTimeout(() => close(entry, 'no hello', Tell.Relay), HELLO_MS), expiry(entry));
    accepted.onClose(() => close(entry, 'connection lost', Tell.Relay));
    void accepted.channel.then((channel) => attach(entry, channel), () => close(entry, 'channel failed', Tell.Relay));
  }

  const where = (match: (entry: Entry) => boolean) => [...entries.values()].filter(match);

  return {
    offer,
    end: (peerId, reason) => where((entry) => peerId === undefined || entry.id === peerId).forEach((entry) => close(entry, reason, Tell.Nobody)),
    kick: (userId) => where((entry) => entry.visitor.userId === userId).forEach((entry) => close(entry, 'removed by the host', Tell.Nobody)),
    setRole: (userId, role) => where((entry) => entry.visitor.userId === userId).forEach((entry) => (entry.visitor = { ...entry.visitor, role })),
    closeAll: (reason) => where(() => true).forEach((entry) => close(entry, reason, Tell.Nobody)),
    visitors: () => where((entry) => entry.stage === Stage.Joined).map((entry) => entry.visitor)
  };
}
