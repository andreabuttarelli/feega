import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import { PHONE_REQUEST_PREFIX } from '../../../../packages/chat-mirror/src';
import { ChatPlace, type ChatAddress } from '../../../../packages/chat-address/src';
import { sealedSocket, type SealableSocket } from '../../../../packages/share-protocol/src/sealed-socket';
import type { AwayAsk } from '../../webview/away-ask';
import { AcpId } from '../ai/acp-agents';
import { NO_PROJECT } from '../ai/project-dir';
import { phoneSays } from '../phone/phone-standing';
import { proofText } from '../phone/proof';
import { OwnerKind } from '../share/owner-device';
import { DEVICE_PARAM, PROJECT_PARAM } from '../share/project-ask';
import { linkKeys, type LinkKeys } from './link-keys';

export enum LinkFailure {
  Unreachable = 'unreachable',
  Refused = 'refused',
  NoAgent = 'no-agent',
  TooBig = 'too-big'
}

export type StartAsk = AwayAsk;

export type Started = { ok: true; chat: string; address: ChatAddress | null } | { ok: false; failure: LinkFailure };

export type LinkDeps = {
  base: string;
  token: () => Promise<string | null>;
  name: string;
  keys: string;
  fetch?: typeof fetch;
  open?: (url: string, cookie: string, hostKey: string) => SealableSocket;
  waitMs?: number;
};

type Wire = { kind?: string; [field: string]: unknown };

export type ComputerLine = {
  say: (message: Wire) => void;
  next: (fits: (message: Wire) => boolean) => Promise<Wire>;
  heard: (listener: (message: Wire) => void) => () => void;
  ended: Promise<void>;
  close: () => void;
};

const ATTACH_PATH = (host: string) => `/api/v1/hosts/${host}/attach`;
const SOCKET_PATH = '/feega-host';
const HOST_KEY_PARAM = 'hk';
const WAIT_MS = 30_000;
const MESSAGE_MAX_BYTES = 700_000;
const OWN_AGENTS: string[] = [AcpId.Claude, AcpId.Codex, AcpId.OpenCode];
const UNVETTED_CHAT = 'new';
const UNREAD_MAX = 500;

class LinkError extends Error {
  constructor(readonly failure: LinkFailure) {
    super(failure);
  }
}

const parsed = (text: string | undefined): Wire | null => {
  try {
    return JSON.parse(String(text)) as Wire;
  } catch {
    return null;
  }
};

const openSealed = (url: string, cookie: string, hostKey: string): SealableSocket => {
  const raw = new WebSocket(url, { headers: { cookie } });
  raw.on('error', () => undefined);

  return sealedSocket(raw as unknown as SealableSocket, { hostKey, hostId: new URL(url).host.split('.')[0] });
};

function lineOn(socket: SealableSocket, waitMs: number): ComputerLine & { opened: Promise<void> } {
  const waiting = new Set<{ fits: (message: Wire) => boolean; take: (message: Wire) => void; fail: () => void }>();
  const listeners = new Set<(message: Wire) => void>();
  const unreachable = () => new LinkError(LinkFailure.Unreachable);
  const unread: Wire[] = [];
  let finish: () => void = () => undefined;
  const ended = new Promise<void>((resolve) => {
    finish = () => resolve();
  });

  const deliverOrKeep = (message: Wire) => {
    listeners.forEach((listener) => listener(message));
    const one = [...waiting].find((each) => each.fits(message));
    if (one) {
      one.take(message);
      return;
    }
    unread.push(message);
    unread.length > UNREAD_MAX && unread.shift();
  };

  const within = <T>(work: (done: (value: T) => void, fail: () => void) => () => void): Promise<T> =>
    new Promise((resolve, reject) => {
      const end = (settle: () => void) => (clearTimeout(timer), leave(), settle());
      const timer = setTimeout(() => end(() => reject(unreachable())), waitMs);
      const leave = work(
        (value) => end(() => resolve(value)),
        () => end(() => reject(unreachable()))
      );
    });

  let shut = () => undefined as void;
  const opened = within<void>((done, fail) => {
    socket.addEventListener('open', () => done());
    shut = fail;

    return () => undefined;
  });

  socket.addEventListener('message', (event) => {
    const message = parsed(event.data);
    message && deliverOrKeep(message);
  });
  socket.addEventListener('close', () => (shut(), waiting.forEach((one) => one.fail()), finish()));

  return {
    opened,
    say: (message) => socket.send(JSON.stringify(message)),
    next: (fits) =>
      within<Wire>((take, fail) => {
        const at = unread.findIndex(fits);
        if (at >= 0) {
          const [kept] = unread.splice(at, 1);
          queueMicrotask(() => take(kept));

          return () => undefined;
        }
        const one = { fits, take, fail };
        waiting.add(one);

        return () => void waiting.delete(one);
      }),
    heard: (listener) => (listeners.add(listener), () => void listeners.delete(listener)),
    ended,
    close: () => (socket.close?.(), finish())
  };
}

const ticketOf = async (host: string, deps: LinkDeps): Promise<{ url: URL; grant: string; cookie: string }> => {
  const send = deps.fetch ?? fetch;
  const bearer = await deps.token();
  if (!bearer) {
    throw new LinkError(LinkFailure.Refused);
  }
  const reply = await send(`${deps.base}${ATTACH_PATH(host)}`, { method: 'POST', headers: { authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(deps.waitMs ?? WAIT_MS) });
  if (!reply.ok) {
    throw new LinkError(LinkFailure.Refused);
  }
  const { url, ownerGrant } = (await reply.json()) as { url: string; ownerGrant: string | null };
  if (!ownerGrant) {
    throw new LinkError(LinkFailure.Refused);
  }
  const entry = await send(url, { redirect: 'manual', signal: AbortSignal.timeout(deps.waitMs ?? WAIT_MS) });
  const cookie = entry.headers.get('set-cookie')?.split(';')[0];
  if (!cookie) {
    throw new LinkError(LinkFailure.Unreachable);
  }

  return { url: new URL(url), grant: ownerGrant, cookie };
};

const socketUrl = (ticket: URL, project: string | null): string => {
  const query = new URLSearchParams({ ...(project && { [PROJECT_PARAM]: project }), [DEVICE_PARAM]: '1' });

  return `${ticket.protocol === 'https:' ? 'wss:' : 'ws:'}//${ticket.host}${SOCKET_PATH}?${query}`;
};

enum Claimed {
  Yes = 'yes',
  Forgotten = 'forgotten'
}

async function claim(line: ComputerLine, host: string, grant: string, keys: LinkKeys, name: string): Promise<Claimed> {
  const known = keys.device(host);
  line.say(known ? { kind: OwnerKind.Hello, grant, device: known } : { kind: OwnerKind.Enroll, grant, name, publicKey: keys.publicKey });
  for (;;) {
    const message = await line.next((one) => String(one.kind).startsWith('owner-'));
    if (message.kind === OwnerKind.Ready) {
      return Claimed.Yes;
    }
    if (message.kind === OwnerKind.Refused) {
      await keys.keep(host, null);
      if (known) {
        return Claimed.Forgotten;
      }
      throw new LinkError(LinkFailure.Refused);
    }
    if (message.kind === OwnerKind.Enrolled) {
      await keys.keep(host, String(message.deviceId));
    }
    if (message.kind === OwnerKind.Challenge && known) {
      line.say({ kind: OwnerKind.Proof, signature: keys.sign(proofText(host, known, String(message.challenge))) });
    }
  }
}

export async function openComputerLine(host: string, project: string | null, deps: LinkDeps): Promise<ComputerLine> {
  const ticket = await ticketOf(host, deps);
  const hostKey = new URLSearchParams(ticket.url.hash.slice(1)).get(HOST_KEY_PARAM);
  if (!hostKey) {
    throw new LinkError(LinkFailure.Refused);
  }
  const keys = await linkKeys(deps.keys);
  const line = lineOn((deps.open ?? openSealed)(socketUrl(ticket.url, project), ticket.cookie, hostKey), deps.waitMs ?? WAIT_MS);
  try {
    await line.opened;
    if ((await claim(line, host, ticket.grant, keys, deps.name)) === Claimed.Yes) {
      return line;
    }
  } catch (error) {
    line.close();
    throw error;
  }
  line.close();

  return openComputerLine(host, project, deps);
}

const agentThere = async (line: ComputerLine, preferred: string): Promise<string> => {
  const reply = line.next((message) => message.kind === 'ai-agents');
  line.say({ kind: 'ai-list' });
  const agents = (await reply).agents as { id: string; installed?: boolean }[];
  const installed = agents.filter((agent) => agent.installed && agent.id !== AcpId.Feega).map((agent) => agent.id);
  const chosen = installed.includes(preferred) ? preferred : OWN_AGENTS.find((id) => installed.includes(id));
  if (!chosen) {
    throw new LinkError(LinkFailure.NoAgent);
  }

  return chosen;
};

const chatThere = async (line: ComputerLine, agent: string, project: string | null): Promise<string> => {
  const request = `${PHONE_REQUEST_PREFIX}${randomUUID()}`;
  const reply = line.next((message) => message.kind === 'ai-chat' && message.request === request);
  line.say({ kind: 'ai-start', agent, request, newChat: true, ...(project === null && { project: NO_PROJECT }) });
  const { chat, refused } = await reply;
  if (typeof chat !== 'string' || refused) {
    throw new LinkError(LinkFailure.Refused);
  }

  return chat;
};

const deliver = async (line: ComputerLine, chat: string, ask: StartAsk): Promise<void> => {
  const id = randomUUID();
  const reply = line.next((message) => (message.kind === 'phone-ack' && message.cid === id) || (message.kind === 'message-refused' && message.of === 'ai-send'));
  line.say({ kind: 'ai-send', chat, text: ask.text, context: null, images: ask.images, mid: id, cid: id });
  if ((await reply).kind !== 'phone-ack') {
    throw new LinkError(LinkFailure.Refused);
  }
};

const carries = (ask: StartAsk): boolean => {
  const message = { kind: 'ai-send', chat: UNVETTED_CHAT, text: ask.text, images: ask.images };

  return Buffer.byteLength(JSON.stringify(message)) <= MESSAGE_MAX_BYTES && phoneSays(message) !== null;
};

export async function startChatOn(ask: StartAsk, deps: LinkDeps): Promise<Started> {
  if (!carries(ask)) {
    return { ok: false, failure: LinkFailure.TooBig };
  }
  let line: ComputerLine | null = null;
  try {
    line = await openComputerLine(ask.computer, ask.project, deps);
    const chat = await chatThere(line, await agentThere(line, ask.agent), ask.project);
    await deliver(line, chat, ask);

    return { ok: true, chat, address: ask.project === null ? null : { place: ChatPlace.Computer, computer: ask.computer, project: ask.project, chat } };
  } catch (error) {
    return { ok: false, failure: error instanceof LinkError ? error.failure : LinkFailure.Unreachable };
  } finally {
    line?.close();
  }
}
