import { WebSocket } from 'ws';
import type { Wire } from '../phone/phone-standing';
import type { ReachAt } from './desk-lines';
import { PEER_HEADER, PEER_PATH, PEER_TAKEN } from './door';

export type AwayPhone = {
  id: string;
  paired: () => boolean;
  hear: (text: string) => void;
  tell: (message: object) => void;
};

export type Reach = { present: () => boolean; reach: (key: string) => Promise<ReachAt | null> };

export type Target = { key: string; chat: string; away: string; listed: () => boolean };

type Line = {
  phone: AwayPhone;
  listed: () => boolean;
  chats: Map<string, string>;
  socket: Promise<WebSocket | null>;
};

const SENDS = 'ai-send';
const LIST_LIMIT_MS = 10_000;
const BUSY = 'busy';
const IDLE = 'idle';
const REFUSED = 'message-refused';
const PHONE_ACK = 'phone-ack';

const socketAt = (at: ReachAt): Promise<WebSocket | null> =>
  new Promise((resolve) => {
    const socket = new WebSocket(`${String(at.url).replace(/^http/, 'ws').replace(/\/$/, '')}${PEER_PATH}`, { headers: { [PEER_HEADER]: at.secret } });
    socket.once('open', () => resolve(socket));
    socket.once('error', () => resolve(null));
  });

const holdsChat = (socket: WebSocket, chat: string): Promise<boolean> =>
  new Promise((resolve) => {
    const settle = (held: boolean) => (clearTimeout(timer), socket.off('message', hear), resolve(held));
    const hear = (data: Buffer) => {
      const message = parsed(String(data));
      message?.kind === 'ai-chats' && settle(Array.isArray(message.chats) && message.chats.some((row: { id?: unknown }) => row.id === chat));
    };
    const timer = setTimeout(() => settle(false), LIST_LIMIT_MS);

    socket.on('message', hear);
    socket.send(JSON.stringify({ kind: 'ai-list' }));
  });

const parsed = (text: string): Wire | null => {
  try {
    return JSON.parse(text) as Wire;
  } catch {
    return null;
  }
};

export function awayLines(reach: Reach) {
  const lines = new Map<string, Line>();
  const used = new Set<string>();

  const drop = (name: string) => {
    const line = lines.get(name);
    lines.delete(name);
    void line?.socket.then((socket) => socket?.close());
  };

  const holds = (name: string, line: Line) => {
    if (line.phone.paired() && line.listed()) {
      return true;
    }
    drop(name);

    return false;
  };

  const carryBack = (name: string, line: Line, text: string) => {
    const message = parsed(text);
    if (!message || !holds(name, line)) {
      return;
    }
    if (message.kind === PEER_TAKEN) {
      line.phone.tell({ kind: PHONE_ACK, cid: message.cid });

      return;
    }
    const away = line.chats.get(String(message.chat));
    away && line.phone.hear(JSON.stringify({ ...message, chat: away }));
  };

  const open = async (name: string, key: string) => {
    const at = await reach.reach(key);
    const socket = at && (await socketAt(at));
    const line = lines.get(name);
    if (!socket || !line || !holds(name, line)) {
      socket?.close();

      return null;
    }
    socket.on('error', () => undefined);
    socket.on('message', (data) => lines.get(name) === line && carryBack(name, line, String(data)));
    socket.on('close', () => lines.get(name) === line && lines.delete(name));

    return socket;
  };

  const nameOf = (phone: AwayPhone, key: string) => `${phone.id}|${key}`;

  const lineFor = (phone: AwayPhone, target: Target) => {
    const name = nameOf(phone, target.key);
    const known = lines.get(name);
    if (known) {
      return { line: known, fresh: false };
    }
    const line: Line = { phone, listed: target.listed, chats: new Map(), socket: Promise.resolve(null) };
    lines.set(name, line);
    used.add(name);
    line.socket = open(name, target.key);

    return { line, fresh: true };
  };

  const failed = (phone: AwayPhone, target: Target, of: unknown) => {
    drop(nameOf(phone, target.key));
    phone.hear(JSON.stringify({ kind: 'ai-state', chat: target.away, state: IDLE }));
    phone.hear(JSON.stringify({ kind: REFUSED, of, chat: target.away }));
  };

  const post = async (line: Line, message: Wire, target: Target, fresh: boolean) => {
    const socket = await line.socket;
    const ready = socket?.readyState === WebSocket.OPEN && (!fresh || (await holdsChat(socket, target.chat)));
    if (!ready) {
      failed(line.phone, target, message.kind);

      return;
    }
    if (!line.phone.paired() || !line.listed()) {
      drop(nameOf(line.phone, target.key));

      return;
    }
    socket!.send(JSON.stringify({ ...message, chat: target.chat, ...(message.mid === undefined && { mid: message.cid }) }));
    fresh && message.kind === SENDS && socket!.send(JSON.stringify({ kind: 'ai-open', chat: target.chat }));
  };

  return {
    carries: (phone: AwayPhone, key: string): boolean => used.has(nameOf(phone, key)),
    send: (phone: AwayPhone, message: Wire, target: Target): void => {
      const { line, fresh } = lineFor(phone, target);
      line.phone = phone;
      line.chats.set(target.chat, target.away);
      fresh && message.kind === SENDS && phone.hear(JSON.stringify({ kind: 'ai-state', chat: target.away, state: BUSY, opening: true }));
      void post(line, message, target, fresh);
    },
    gone: (phone: AwayPhone): void => [...lines].filter(([, line]) => line.phone === phone).forEach(([name]) => drop(name))
  };
}
