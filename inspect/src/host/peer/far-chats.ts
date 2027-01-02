import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { applyChange, applyChanges, type Change, type Mirror } from '../../../../packages/chat-mirror/src';
import { AiState, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { AgentEventKind } from '../ai/agent-session';
import type { Item } from '../ai/transcript';
import { feegaHome } from '../feega-home';
import { VIA_PHONE } from '../phone/phone-standing';
import type { Transport } from '../platform';
import { openComputerLine, type ComputerLine } from './computer-link';
import { PHONE_PING, watchLine, type LineWatch } from './line-watch';

const FAR = 'far';
const SEPARATOR = ':';
const PREFIX = `${FAR}${SEPARATOR}`;
const SAFE_COMPUTER = /^[A-Za-z0-9_-]+$/;
const OFF_TEXT = 'That computer is off.';
const OPEN = 'ai-open';
const SEND = 'ai-send';
const RELEASE = 'ai-release';
const DELETE = 'ai-delete';
const ACK = 'phone-ack';
const REFUSED = 'message-refused';
const OUTGOING = new Set<string>([OPEN, SEND, 'ai-cancel', 'ai-answer', 'ai-image-get', 'ai-queue-edit', 'ai-queue-remove', 'ai-mode', 'ai-config', 'ai-retry', 'ai-rename', 'ai-delete', RELEASE]);
const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
const SEND_TTL_MS = 120_000;
const NOT_OWNER = 'Only the owner can use another computer.';
const UNSUPPORTED = 'This message is not supported on another computer.';
const NO_ANSWER = 'That computer did not answer.';

type Wire = { kind?: string; chat?: unknown; request?: unknown; cid?: unknown; hash?: unknown; [field: string]: unknown };

type Pending = {
  chat: Chat;
  wire: Wire;
  cid: string;
  at: number;
  stop: () => void;
};

type Chat = {
  id: string;
  raw: string;
  box: Box;
  shown: boolean;
  mirror: Mirror<Item> | null;
  snapshot: Wire | null;
  agent: string | null;
  state: AiState;
  offTold: boolean;
  request: string | undefined;
  resyncing: boolean;
};

type Box = {
  computer: string;
  line: ComputerLine | null;
  opening: boolean;
  online: boolean;
  opened: boolean;
  down: boolean;
  retryIndex: number;
  retry: (() => void) | null;
  watch: LineWatch | null;
  chats: Map<string, Chat>;
  acks: Map<string, Chat>;
  pending: Map<string, Pending>;
  images: Map<string, Chat>;
};

export type FarDeps = {
  base: string;
  token: () => Promise<string | null>;
  name?: string;
  keys?: string;
  fetch?: typeof fetch;
  open?: (computer: string) => Promise<ComputerLine>;
  retry?: number[];
  now?: () => number;
  later?: (ms: number, run: () => void) => () => void;
  waitMs?: number;
};

export type FarChats = { transport: Transport; stop: () => void };

export const parseFar = (id: unknown): { computer: string; chat: string } | null => {
  if (typeof id !== 'string' || !id.startsWith(PREFIX)) {
    return null;
  }
  const at = id.indexOf(SEPARATOR, PREFIX.length);
  if (at < 0) {
    return null;
  }
  const computer = id.slice(PREFIX.length, at);
  const chat = id.slice(at + 1);
  if (!SAFE_COMPUTER.test(computer) || chat === '') {
    return null;
  }

  return { computer, chat };
};

const defaultLater = (ms: number, run: () => void) => {
  const timer = setTimeout(run, ms);
  timer.unref?.();

  return () => clearTimeout(timer);
};

export function farChats(transport: Transport, deps: FarDeps): FarChats {
  const now = deps.now ?? Date.now;
  const later = deps.later ?? defaultLater;
  const delays = deps.retry ?? RETRY_MS;
  const boxes = new Map<string, Box>();
  let stopped = false;

  const openDefault = async (computer: string) => {
    const bearer = await deps.token().catch(() => null);
    if (!bearer) {
      throw new Error(REFUSED);
    }

    return openComputerLine(computer, null, {
      base: deps.base,
      token: deps.token,
      name: deps.name ?? hostname(),
      keys: deps.keys ?? join(feegaHome(), 'computer-links.json'),
      ...(deps.fetch !== undefined && { fetch: deps.fetch }),
      ...(deps.waitMs !== undefined && { waitMs: deps.waitMs })
    });
  };
  const open = deps.open ?? openDefault;

  const boxOf = (computer: string): Box => {
    const known = boxes.get(computer);
    if (known) {
      return known;
    }
    const box: Box = { computer, line: null, opening: false, online: false, opened: false, down: false, retryIndex: 0, retry: null, watch: null, chats: new Map(), acks: new Map(), pending: new Map(), images: new Map() };
    boxes.set(computer, box);

    return box;
  };

  const chatOf = (box: Box, raw: string): Chat => {
    const known = box.chats.get(raw);
    if (known) {
      return known;
    }
    const chat: Chat = { id: `${PREFIX}${box.computer}${SEPARATOR}${raw}`, raw, box, shown: false, mirror: null, snapshot: null, agent: null, state: AiState.Idle, offTold: false, request: undefined, resyncing: false };
    box.chats.set(raw, chat);

    return chat;
  };

  const anyShown = (box: Box) => [...box.chats.values()].some((chat) => chat.shown);

  const send = (message: ViewMessage) => transport.send(message);

  const isFarChat = (chat: unknown): chat is string => typeof chat === 'string' && chat.startsWith(PREFIX);

  const fromOwner = (wire: Wire): boolean => {
    if (wire.by !== undefined) {
      return false;
    }
    if (wire.via !== undefined && wire.via !== VIA_PHONE) {
      return false;
    }

    return true;
  };

  const sendLine = (box: Box, message: Wire): boolean => {
    const line = box.line;
    if (!line) {
      return false;
    }
    try {
      line.say(message);

      return true;
    } catch {
      box.line = null;
      box.watch?.stop();
      box.watch = null;
      box.online = false;
      box.down = true;
      line.close();
      offBox(box);
      scheduleRetry(box);

      return false;
    }
  };

  const cachedOf = (chat: Chat, request: string | undefined): Wire => {
    const mirror = chat.mirror;
    const base = chat.snapshot ?? { kind: 'ai-chat', chat: chat.id, agent: chat.agent ?? undefined, items: [], modes: [], mode: null, configs: [] };
    const fields = { ...base, request, state: AiState.Idle, ...(mirror !== null && { items: mirror.items, epoch: mirror.epoch, seq: mirror.seq }) };

    return fields;
  };

  const sendCached = (chat: Chat, request: string | undefined) => {
    send({ ...cachedOf(chat, request), chat: chat.id } as unknown as ViewMessage);
  };

  const tellOff = (chat: Chat) => {
    send({ kind: ToView.AiState, state: AiState.Idle, chat: chat.id, ...(chat.agent !== null && { agent: chat.agent }) } as unknown as ViewMessage);
    if (chat.offTold) {
      return;
    }
    chat.offTold = true;
    send({ kind: ToView.AiEvent, chat: chat.id, local: true, event: { kind: AgentEventKind.Notice, text: OFF_TEXT } } as unknown as ViewMessage);
  };

  const offBox = (box: Box) => {
    box.online = false;
    [...box.chats.values()].forEach((chat) => (chat.resyncing = false));
    [...box.chats.values()].filter((chat) => chat.shown).forEach((chat) => tellOff(chat));
  };

  const scheduleRetry = (box: Box) => {
    if (stopped || box.retry !== null || !anyShown(box) || box.opening || box.line !== null) {
      return;
    }
    const wait = delays.length > 0 ? delays[Math.min(box.retryIndex, delays.length - 1)] : RETRY_MS[0]!;
    box.retryIndex += 1;
    box.retry = later(wait, () => {
      box.retry = null;
      openBox(box);
    });
  };

  const ended = (box: Box, line: ComputerLine) => {
    if (box.line !== line) {
      return;
    }
    box.line = null;
    box.watch?.stop();
    box.watch = null;
    box.down = true;
    offBox(box);
    scheduleRetry(box);
  };

  const sendOpen = (box: Box, chat: Chat) => {
    const mirror = chat.mirror;
    const have = mirror !== null ? { epoch: mirror.epoch, seq: mirror.seq } : undefined;
    sendLine(box, { kind: OPEN, chat: chat.raw, ...(chat.request !== undefined && { request: chat.request }), ...(have !== undefined && { have }) });
  };

  const resumeAll = (box: Box, line: ComputerLine) => {
    [...box.chats.values()].filter((chat) => chat.shown).forEach((chat) => {
      const mirror = chat.mirror;
      const have = mirror !== null ? { epoch: mirror.epoch, seq: mirror.seq } : undefined;
      try {
        line.say({ kind: OPEN, chat: chat.raw, ...(chat.request !== undefined && { request: chat.request }), ...(have !== undefined && { have }) });
      } catch {
        ended(box, line);
      }
    });
  };

  const resync = (chat: Chat) => {
    if (chat.resyncing) {
      return;
    }
    chat.resyncing = true;
    sendLine(chat.box, { kind: OPEN, chat: chat.raw, ...(chat.request !== undefined && { request: chat.request }) });
  };

  const closeBox = (box: Box) => {
    box.retry?.();
    box.retry = null;
    box.watch?.stop();
    box.watch = null;
    const line = box.line;
    box.line = null;
    box.online = false;
    box.down = false;
    line?.close();
  };

  function openBox(box: Box) {
    if (stopped || box.opening || box.line !== null || !anyShown(box)) {
      return;
    }
    box.retry?.();
    box.retry = null;
    box.opening = true;
    void Promise.resolve()
      .then(() => open(box.computer))
      .then(
        (line) => {
          box.opening = false;
          if (stopped || !anyShown(box) || box.line !== null) {
            line.close();
            return;
          }
          box.line = line;
          box.online = true;
          box.opened = true;
          box.down = false;
          box.retryIndex = 0;
          box.watch = watchLine({
            now,
            later,
            say: () => sendLine(box, { kind: PHONE_PING }),
            lost: () => {
              if (box.line !== line) {
                return;
              }
              line.close();
              ended(box, line);
            }
          });
          line.heard((message) => {
            if (box.line !== line) {
              return;
            }
            box.watch?.heard();
            heard(box, message as Wire);
          });
          void line.ended.then(() => ended(box, line), () => ended(box, line));
          resumeAll(box, line);
          resendPending(box, line);
        },
        () => {
          box.opening = false;
          if (stopped) {
            return;
          }
          box.down = true;
          offBox(box);
          [...box.chats.values()].filter((chat) => chat.shown && (chat.snapshot !== null || chat.mirror !== null || chat.request !== undefined)).forEach((chat) => {
            const request = chat.request;
            chat.request = undefined;
            sendCached(chat, request);
          });
          scheduleRetry(box);
        }
      );
  }

  const takeState = (chat: Chat, message: Wire) => {
    if (typeof message.state === 'string') {
      chat.state = message.state as AiState;
    }
    if (typeof message.agent === 'string') {
      chat.agent = message.agent;
    }
    chat.offTold = false;
    send({ ...message, chat: chat.id } as unknown as ViewMessage);
  };

  const takeChange = (chat: Chat, message: Wire) => {
    const epoch = typeof message.epoch === 'string' ? message.epoch : null;
    const change = message.change as Change<Item> | undefined;
    if (chat.mirror !== null && epoch !== null && change !== undefined) {
      const next = applyChange(chat.mirror, epoch, change);
      if (next === null) {
        resync(chat);
      } else {
        chat.mirror = next;
      }
    }
    chat.offTold = false;
    send({ ...message, chat: chat.id } as unknown as ViewMessage);
  };

  const applySnapshot = (chat: Chat, message: Wire): boolean => {
    const epoch = typeof message.epoch === 'string' ? message.epoch : null;
    const seq = typeof message.seq === 'number' ? message.seq : null;
    const changes = Array.isArray(message.changes) ? (message.changes as Change<Item>[]) : null;
    const items = Array.isArray(message.items) ? (message.items as Item[]) : [];
    if (epoch === null || seq === null) {
      chat.mirror = Array.isArray(message.items) ? null : chat.mirror;

      return true;
    }
    if (changes === null) {
      chat.mirror = { epoch, seq, items };

      return true;
    }
    if (chat.mirror === null || chat.mirror.epoch !== epoch) {
      resync(chat);

      return false;
    }
    const next = applyChanges(chat.mirror, epoch, changes);
    if (next === null) {
      resync(chat);

      return false;
    }
    chat.mirror = next;

    return true;
  };

  const takeChat = (chat: Chat, message: Wire) => {
    if (!applySnapshot(chat, message)) {
      return;
    }
    chat.resyncing = false;
    chat.offTold = false;
    if (typeof message.agent === 'string') {
      chat.agent = message.agent;
    }
    if (typeof message.state === 'string') {
      chat.state = message.state as AiState;
    }
    if (typeof message.request === 'string' && message.request === chat.request) {
      chat.request = undefined;
    }
    const mirror = chat.mirror;
    const rest = Object.fromEntries(Object.entries(message).filter(([key]) => key !== 'changes')) as Wire;
    const fields = { ...rest, chat: chat.id, ...(mirror !== null && { items: mirror.items, epoch: mirror.epoch, seq: mirror.seq }) };
    chat.snapshot = fields;
    send(fields as unknown as ViewMessage);
  };

  const takeImage = (chat: Chat, message: Wire) => {
    const hash = typeof message.hash === 'string' ? message.hash : null;
    if (hash !== null) {
      chat.box.images.delete(hash);
    }
    send({ ...message, chat: chat.id } as unknown as ViewMessage);
  };

  const takeAck = (chat: Chat, message: Wire) => {
    if (typeof message.cid === 'string') {
      dropPending(chat.box, message.cid);
      chat.box.acks.delete(message.cid);
    }
    send({ ...message, chat: chat.id } as unknown as ViewMessage);
  };

  const BEHIND: Record<string, (chat: Chat, message: Wire) => void> = {
    'ai-chat': takeChat,
    'ai-change': takeChange,
    'ai-state': takeState,
    'ai-event': (chat, message) => {
      chat.offTold = false;
      send({ ...message, chat: chat.id } as unknown as ViewMessage);
    },
    'ai-queue': (chat, message) => {
      chat.offTold = false;
      send({ ...message, chat: chat.id } as unknown as ViewMessage);
    },
    'ai-image-data': takeImage,
    [ACK]: takeAck,
    [REFUSED]: (chat, message) => {
      if (typeof message.cid === 'string') {
        dropPending(chat.box, message.cid);
        chat.box.acks.delete(message.cid);
      }
      send({ ...message, chat: chat.id } as unknown as ViewMessage);
    }
  };

  function heard(box: Box, message: Wire) {
    const raw = typeof message.chat === 'string' ? message.chat : null;
    let chat = raw !== null ? box.chats.get(raw) : undefined;
    if (!chat && typeof message.cid === 'string') {
      chat = box.acks.get(message.cid);
    }
    if (!chat && typeof message.request === 'string') {
      chat = [...box.chats.values()].find((each) => each.request === message.request);
    }
    if (!chat && typeof message.hash === 'string') {
      chat = box.images.get(message.hash);
    }
    if (!chat) {
      return;
    }
    BEHIND[String(message.kind)]?.(chat, message);
  }

  const refuseWire = (chat: string, message: HostMessage | Wire, reason: string) => {
    const wire = message as Wire;
    send({ kind: ToView.MessageRefused, of: String(wire.kind ?? ''), reason, chat, ...(typeof wire.cid === 'string' && { cid: wire.cid }) } as unknown as ViewMessage);
  };

  const refuse = (chat: Chat, message: HostMessage, reason: string) => refuseWire(chat.id, message, reason);

  const dropPending = (box: Box, cid: string) => {
    const pending = box.pending.get(cid);
    if (!pending) {
      return;
    }
    pending.stop();
    box.pending.delete(cid);
  };

  const expirePending = (box: Box, cid: string) => {
    const pending = box.pending.get(cid);
    if (!pending) {
      return;
    }
    dropPending(box, cid);
    box.acks.delete(cid);
    refuseWire(pending.chat.id, pending.wire, NO_ANSWER);
  };

  const keepPending = (chat: Chat, wire: Wire, cid: string) => {
    const box = chat.box;
    const pending: Pending = { chat, wire, cid, at: now(), stop: () => undefined };
    box.pending.set(cid, pending);
    pending.stop = later(SEND_TTL_MS, () => expirePending(box, cid));
  };

  const refusePending = (chat: Chat) => {
    const box = chat.box;
    [...box.pending.values()].filter((pending) => pending.chat === chat).forEach((pending) => {
      dropPending(box, pending.cid);
      box.acks.delete(pending.cid);
      refuseWire(chat.id, pending.wire, NO_ANSWER);
    });
  };

  const resendPending = (box: Box, line: ComputerLine) => {
    [...box.pending.values()].forEach((pending) => {
      if (box.line !== line) {
        return;
      }
      if (!pending.chat.shown || now() - pending.at > SEND_TTL_MS) {
        expirePending(box, pending.cid);
        return;
      }
      sendLine(box, pending.wire);
    });
  };

  const sendWire = (chat: Chat, message: HostMessage, wire: Wire): boolean => {
    if (chat.box.line === null) {
      refuse(chat, message, OFF_TEXT);
      if (String(wire.kind) === SEND) {
        tellOff(chat);
      }

      return true;
    }
    const sent = sendLine(chat.box, wire);
    if (!sent) {
      refuse(chat, message, OFF_TEXT);
    }

    return true;
  };

  const cidOf = (wire: Wire): string => {
    if (typeof wire.cid === 'string') {
      return wire.cid;
    }
    if (typeof wire.mid === 'string') {
      return wire.mid;
    }

    return randomUUID();
  };

  const startSend = (chat: Chat, message: HostMessage): boolean => {
    const wire = message as unknown as Wire;
    const cid = cidOf(wire);
    const mid = typeof wire.mid === 'string' ? wire.mid : cid;
    const outgoing = { ...wire, chat: chat.raw, cid, mid };
    if (chat.box.line === null) {
      refuse(chat, message, OFF_TEXT);
      tellOff(chat);

      return true;
    }
    if (!sendLine(chat.box, outgoing)) {
      refuse(chat, message, OFF_TEXT);

      return true;
    }
    chat.box.acks.set(cid, chat);
    keepPending(chat, outgoing, cid);

    return true;
  };

  const startOpen = (chat: Chat, message: HostMessage): boolean => {
    const wire = message as unknown as Wire;
    chat.shown = true;
    chat.request = typeof wire.request === 'string' ? wire.request : undefined;
    const box = chat.box;
    if (box.line !== null) {
      sendOpen(box, chat);

      return true;
    }
    if (box.opening) {
      return true;
    }
    if (box.down && box.opened) {
      const request = chat.request;
      chat.request = undefined;
      sendCached(chat, request);
      tellOff(chat);
    }
    openBox(box);

    return true;
  };

  const startRelease = (chat: Chat): boolean => {
    const wasShown = chat.shown;
    chat.shown = false;
    refusePending(chat);
    if (wasShown && chat.box.line !== null) {
      sendLine(chat.box, { kind: RELEASE, chat: chat.raw });
    }
    if (!anyShown(chat.box)) {
      closeBox(chat.box);
    }

    return true;
  };

  const startDelete = (chat: Chat, message: HostMessage): boolean => {
    const wire = message as unknown as Wire;
    refusePending(chat);
    const sent = chat.box.line !== null ? sendLine(chat.box, { ...wire, chat: chat.raw }) : false;
    if (!sent) {
      refuse(chat, message, OFF_TEXT);
    }
    chat.shown = false;
    chat.box.chats.delete(chat.raw);
    if (!anyShown(chat.box)) {
      closeBox(chat.box);
    }

    return true;
  };

  const ACTIONS: Record<string, (chat: Chat, message: HostMessage) => boolean> = {
    [OPEN]: startOpen,
    [SEND]: startSend,
    [RELEASE]: (chat) => startRelease(chat),
    [DELETE]: startDelete,
    'ai-image-get': (chat, message) => {
      const image = (message as unknown as Wire).image as { hash?: unknown } | null;
      if (typeof image?.hash === 'string') {
        chat.box.images.set(image.hash, chat);
      }

      return sendWire(chat, message, { ...(message as unknown as Wire), chat: chat.raw });
    }
  };

  const handlePanel = (message: HostMessage): boolean => {
    const wire = message as unknown as Wire;
    if (!isFarChat(wire.chat)) {
      return false;
    }
    const kind = String(wire.kind ?? '');
    if (!fromOwner(wire)) {
      refuseWire(wire.chat, message, NOT_OWNER);

      return true;
    }
    const parsed = parseFar(wire.chat);
    if (!parsed || !OUTGOING.has(kind)) {
      refuseWire(wire.chat, message, UNSUPPORTED);

      return true;
    }
    const box = boxOf(parsed.computer);
    const chat = chatOf(box, parsed.chat);
    if (Object.hasOwn(ACTIONS, kind)) {
      return ACTIONS[kind]!(chat, message);
    }

    return sendWire(chat, message, { ...wire, chat: chat.raw });
  };

  const says = (message: HostMessage): boolean => {
    const wire = message as unknown as Wire;
    try {
      return handlePanel(message);
    } catch {
      return isFarChat(wire.chat);
    }
  };

  const stop = () => {
    stopped = true;
    boxes.forEach((box) => {
      box.retry?.();
      box.retry = null;
      box.watch?.stop();
      box.watch = null;
      box.pending.forEach((pending) => pending.stop());
      box.pending.clear();
      const line = box.line;
      box.line = null;
      box.online = false;
      line?.close();
      box.chats.clear();
      box.acks.clear();
      box.images.clear();
    });
    boxes.clear();
  };

  return {
    transport: {
      send: (message) => transport.send(message),
      receive: (handle) => transport.receive((message) => {
        if (!says(message)) {
          handle(message);
        }
      })
    },
    stop
  };
}
