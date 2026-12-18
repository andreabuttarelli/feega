import { CHUNK_BYTES, Side, bindProof, type PeerHelloBody } from '../../../../../packages/share-protocol/src/p2p';
import { FrameType, decodeFrame, encodeFrame, jsonFrame, type Frame, type VisitorInfo } from '../../../../../packages/share-protocol/src/frame';
import { Reassembler, splitMessage } from '../../../../../packages/share-protocol/src/p2p-wire';
import type { AcceptedPeer, PeerChannel, PeerRuntime } from './runtime';

export const VISITOR_FP = 'aa:bb:cc';
export const HOST_FP = '11:22:33';
export const BIND_KEY = 'k'.repeat(43);
export const ada: VisitorInfo = { userId: 'ada', name: 'Ada', role: 'editor' };

export const sdpOf = (fp: string) => ['v=0', 'o=- 1 2 IN IP4 0.0.0.0', 's=-', 't=0 0', `a=fingerprint:sha-256 ${fp}`, 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', ''].join('\r\n');

export class FakeChannel implements PeerChannel {
  sent: Uint8Array[] = [];
  closed = false;
  held = 0;
  private message: (part: Uint8Array) => void = () => undefined;
  private close_: () => void = () => undefined;
  private drain: () => void = () => undefined;

  send = (part: Uint8Array) => void this.sent.push(part);
  buffered = () => this.held;
  close = () => {
    this.closed = true;
    this.close_();
  };
  onMessage = (listener: (part: Uint8Array) => void) => void (this.message = listener);
  onClose = (listener: () => void) => void (this.close_ = listener);
  onDrain = (listener: () => void) => void (this.drain = listener);

  receive(frame: Frame) {
    splitMessage(encodeFrame(frame), CHUNK_BYTES).forEach((part) => this.message(part));
  }

  empty() {
    this.held = 0;
    this.drain();
  }

  frames(): Frame[] {
    const reassembler = new Reassembler(Infinity);
    return this.sent.flatMap((part) => {
      const whole = reassembler.push(part);
      return whole ? [decodeFrame(whole)!] : [];
    });
  }
}

export type Fake = { channel: FakeChannel; accepted: AcceptedPeer; closed: () => boolean; dropped: () => void };

export function fakeRuntime(over: { remoteFp?: string | null; fail?: boolean } = {}) {
  const made: Fake[] = [];
  const runtime: PeerRuntime = {
    accept: async () => {
      if (over.fail) {
        throw new Error('no addon');
      }
      const channel = new FakeChannel();
      let closed = false;
      let drop: () => void = () => undefined;
      const accepted: AcceptedPeer = { answer: sdpOf(HOST_FP), channel: Promise.resolve(channel), remoteFingerprint: () => (over.remoteFp === undefined ? VISITOR_FP : over.remoteFp), onClose: (listener) => (drop = listener), close: () => (closed = true) };
      made.push({ channel, accepted, closed: () => closed, dropped: () => drop() });
      return accepted;
    }
  };

  return { runtime, made };
}


export const hello = async (peerId = 'peer-1', side = Side.Visitor, key = BIND_KEY): Promise<Frame> => jsonFrame(0, FrameType.PeerHello, { peerId, proof: await bindProof(key, side, peerId, VISITOR_FP, HOST_FP) } satisfies PeerHelloBody);

