import type { IncomingMessage } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import type { WebSocket } from 'ws';
import { Peer } from '../phone/phone-session';
import { phoneHears, phoneSays, VIA_PHONE, type Wire } from '../phone/phone-standing';

export const PEER_PATH = '/peer';
export const PEER_HEADER = 'x-feega-peer';
export const PEER_TAKEN = 'peer-taken';

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
const REFUSED = 'message-refused';

export type PeerDoor = { secret: () => string | null; peers: (count: number) => void; kept: (chat: string, mid: string) => boolean };

const KEPT_POLL_MS = 200;
const OUTBOXED = 'ai-send';

const same = (given: string, held: string) => given.length === held.length && timingSafeEqual(Buffer.from(given), Buffer.from(held));

export const opensDoor = (request: IncomingMessage, door: PeerDoor | undefined): boolean => {
  const held = door?.secret();
  const given = request.headers[PEER_HEADER];

  return request.url === PEER_PATH && LOOPBACK.includes(request.socket.remoteAddress ?? '') && typeof given === 'string' && Boolean(held) && same(given, held!);
};

const parsed = (text: string): Wire | null => {
  try {
    return JSON.parse(text) as Wire;
  } catch {
    return null;
  }
};

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function seatedPeer(socket: WebSocket, door: PeerDoor): Peer {
  const tell = (message: object) => socket.send(JSON.stringify(message));

  const acknowledge = async (message: Wire) => {
    while (message.kind === OUTBOXED && !door.kept(String(message.chat), String(message.mid))) {
      await pause(KEPT_POLL_MS);
      if (socket.readyState !== socket.OPEN) {
        return;
      }
    }
    tell({ kind: PEER_TAKEN, cid: message.cid });
  };

  const peer = new Peer((text) => {
    const heard = phoneHears(text);
    heard !== null && socket.send(heard);
  });

  peer.terminate = () => socket.terminate();
  socket.on('close', () => void peer.emit('close'));
  socket.on('message', (data) => {
    const message = parsed(String(data));
    if (!message) {
      return;
    }
    const vetted = phoneSays(message);
    if (!vetted) {
      tell({ kind: REFUSED, of: String(message.kind), chat: message.chat });

      return;
    }
    peer.emit('message', JSON.stringify({ ...vetted, via: VIA_PHONE }), false);
    typeof message.cid === 'string' && void acknowledge(message);
  });

  return peer;
}
