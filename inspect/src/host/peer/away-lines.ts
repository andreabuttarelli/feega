import { WebSocket } from 'ws';
import type { Wire } from '../phone/phone-standing';
import type { ReachAt } from './desk-lines';
import { PEER_HEADER, PEER_PATH, PEER_TAKEN } from './door';

export type AwayPhone = {
  id: string;
  paired: () => boolean;
  hear: (text: string) => void;
  tell: (message: object) => void;
  relist: () => void;
};

export type Reach = { present: () => boolean; reach: (key: string) => Promise<ReachAt | null> };

export type Target = { key: string; chat: string; away: string; listed: () => boolean };

type Line = {
  phone: AwayPhone;
  listed: () => boolean;
  chats: Map<string, string>;
  socket: Promise<WebSocket | null>;
  held: Promise<Set<unknown>> | null;
};

type Waiting = { message: Wire; target: Target; sent: boolean };

type Queue = { phone: AwayPhone; messages: Map<string, Waiting>; timer: ReturnType<typeof setTimeout> | null; tries: number };

const SENDS = 'ai-send';
const LIST_LIMIT_MS = 10_000;
const BUSY = 'busy';
const IDLE = 'idle';
const REFUSED = 'message-refused';
const PHONE_ACK = 'phone-ack';
const PHONE_HELD = 'phone-held';
const TAKEN_BACK = 'phone-taken-back';
const RETRY_MS = [2000, 5000, 10_000, 30_000];

const socketAt = (at: ReachAt): Promise<WebSocket | null> =>
  new Promise((resolve) => {
    const socket = new WebSocket(`${String(at.url).replace(/^http/, 'ws').replace(/\/$/, '')}${PEER_PATH}`, { headers: { [PEER_HEADER]: at.secret } });
    socket.once('open', () => resolve(socket));
    socket.once('error', () => resolve(null));
  });

const chatsAt = (socket: WebSocket): Promise<Set<unknown>> =>
  new Promise((resolve) => {
    const settle = (chats: { id?: unknown }[]) => (clearTimeout(timer), socket.off('message', hear), resolve(new Set(chats.map((row) => row.id))));
    const hear = (data: Buffer) => {
      const message = parsed(String(data));
      message?.kind === 'ai-chats' && settle(Array.isArray(message.chats) ? message.chats : []);
    };
    const timer = setTimeout(() => settle([]), LIST_LIMIT_MS);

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

const outboxed = (message: Wire): string | null => (message.kind === SENDS && typeof message.cid === 'string' ? message.cid : null);

export const heldNotice = (cid: string, chat: string) => ({ kind: PHONE_HELD, cid, chat });

export function awayLines(reach: Reach, delays: number[] = RETRY_MS) {
  const lines = new Map<string, Line>();
  const queues = new Map<string, Queue>();
  const used = new Set<string>();

  const nameOf = (phone: AwayPhone, key: string) => `${phone.id}|${key}`;

  const drop = (name: string) => {
    const line = lines.get(name);
    lines.delete(name);
    void line?.socket.then((socket) => socket?.close());
  };

  const forget = (name: string) => {
    clearTimeout(queues.get(name)?.timer ?? undefined);
    queues.delete(name);
    drop(name);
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
      queues.get(name)?.messages.delete(String(message.cid));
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
    socket.on('close', () => lines.get(name) === line && interrupted(name));

    return socket;
  };

  const lineFor = (phone: AwayPhone, target: Target) => {
    const name = nameOf(phone, target.key);
    const known = lines.get(name);
    if (known) {
      return { line: known, fresh: false };
    }
    const line: Line = { phone, listed: target.listed, chats: new Map(), socket: Promise.resolve(null), held: null };
    lines.set(name, line);
    used.add(name);
    line.socket = open(name, target.key);

    return { line, fresh: true };
  };

  const retryLater = (name: string) => {
    const queue = queues.get(name);
    if (!queue || queue.timer || !queue.messages.size) {
      return;
    }
    const delay = delays[Math.min(queue.tries, delays.length - 1)];
    queue.tries += 1;
    queue.timer = setTimeout(() => {
      queue.timer = null;
      if (!queue.phone.paired()) {
        forget(name);

        return;
      }
      [...queue.messages.values()].filter((waiting) => !waiting.sent).forEach((waiting) => deliver(queue.phone, waiting.message, waiting.target));
    }, delay);
    queue.timer.unref?.();
  };

  const keep = (name: string, chat: string) => {
    const queue = queues.get(name);
    queue?.messages.forEach((waiting, cid) => {
      if (waiting.target.chat !== chat) {
        return;
      }
      waiting.sent = false;
      queue.phone.hear(JSON.stringify({ kind: 'ai-state', chat: waiting.target.away, state: IDLE }));
      queue.phone.tell(heldNotice(cid, waiting.target.away));
    });
    retryLater(name);
  };

  const interrupted = (name: string) => {
    lines.delete(name);
    new Set([...(queues.get(name)?.messages.values() ?? [])].map((waiting) => waiting.target.chat)).forEach((chat) => keep(name, chat));
  };

  const failed = (phone: AwayPhone, target: Target, message: Wire) => {
    const name = nameOf(phone, target.key);
    drop(name);
    if (outboxed(message)) {
      keep(name, target.chat);

      return;
    }
    phone.hear(JSON.stringify({ kind: 'ai-state', chat: target.away, state: IDLE }));
    phone.hear(JSON.stringify({ kind: REFUSED, of: message.kind, chat: target.away }));
  };

  const post = async (line: Line, message: Wire, target: Target): Promise<boolean> => {
    const socket = await line.socket;
    if (socket?.readyState !== WebSocket.OPEN) {
      return false;
    }
    line.held ??= chatsAt(socket);
    if (!(await line.held).has(target.chat) || socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    if (!line.phone.paired() || !line.listed()) {
      drop(nameOf(line.phone, target.key));

      return true;
    }
    const cid = outboxed(message);
    const waiting = cid === null ? undefined : queues.get(nameOf(line.phone, target.key))?.messages.get(cid);
    if (cid !== null && !waiting) {
      return true;
    }
    waiting && (waiting.sent = true);
    socket.send(JSON.stringify({ ...message, chat: target.chat, ...(message.mid === undefined && { mid: message.cid }) }));

    return true;
  };

  const deliver = (phone: AwayPhone, message: Wire, target: Target): void => {
    const { line, fresh } = lineFor(phone, target);
    line.phone = phone;
    line.chats.set(target.chat, target.away);
    fresh && message.kind === SENDS && phone.hear(JSON.stringify({ kind: 'ai-state', chat: target.away, state: BUSY, opening: true }));
    void post(line, message, target).then((posted) => {
      if (lines.get(nameOf(phone, target.key)) !== line) {
        return;
      }
      if (!posted) {
        failed(phone, target, message);

        return;
      }
      fresh && message.kind === SENDS && void line.socket.then((socket) => socket?.send(JSON.stringify({ kind: 'ai-open', chat: target.chat })));
    });
  };

  const queued = (phone: AwayPhone, cid: string, message: Wire, target: Target) => {
    const name = nameOf(phone, target.key);
    const queue = queues.get(name) ?? { phone, messages: new Map<string, Waiting>(), timer: null, tries: 0 };
    queues.set(name, queue);
    queue.phone = phone;
    queue.messages.set(cid, { message, target, sent: false });
  };

  return {
    carries: (phone: AwayPhone, key: string): boolean => used.has(nameOf(phone, key)),
    send: (phone: AwayPhone, message: Wire, target: Target): void => {
      const cid = outboxed(message);
      cid !== null && queued(phone, cid, message, target);
      deliver(phone, message, target);
    },
    takeBack: (phone: AwayPhone, key: string, cid: string, chat: string): void => {
      const queue = queues.get(nameOf(phone, key));
      if (queue?.messages.get(cid)?.sent) {
        return;
      }
      queue?.messages.delete(cid);
      phone.tell({ kind: TAKEN_BACK, chat, cid });
    },
    gone: (phone: AwayPhone): void => [...new Set([...queues.keys(), ...lines.keys()])].filter((name) => (queues.get(name) ?? lines.get(name))?.phone === phone).forEach(forget)
  };
}
