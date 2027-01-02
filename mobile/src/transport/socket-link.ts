import { Refusal, SEALED_OVERHEAD_BYTES, SEALED_PREFIX } from '../seal/seal';
import { sealedSocket, type SealableSocket } from '../seal/sealed-socket';
import type { HostLink } from './host';
import { OwnerRefused, claimOwner } from './owner-claim';
import { phoneLink } from './link-log';
import { partsJoiner } from './parts';
import { PairingLost, handshake } from './phone-auth';
import type { SocketTarget } from './relay';

type Wire = { kind: string; [key: string]: any };
type Event = { data?: string };
type Closing = { code?: number };

enum Dropped {
  Silent = 'nothing heard',
  NoPong = 'no answer to ping',
  Asked = 'closed by the phone'
}

export const CONNECT_TIMEOUT_MS = 4000;
export const HEARTBEAT_MS = 5000;
const MISSED_BEATS = 3;
export const SILENT_DROP_MS = HEARTBEAT_MS * MISSED_BEATS;
export const CHECK_MS = 3000;
export const HEAVY_SILENT_MS = 90_000;
const HEAVY_ASK = 'ai-open';
const HEAVY_ANSWER = 'ai-chat';
const HEAVY_REFUSAL = 'message-refused';
const UNREACHABLE = 'Could not reach the computer. Open Feega on it, check that both are online, then try again.';
const SLOW = 'Could not reach the computer in time. Check your internet, then try again.';
const HUNG_UP = 'The computer closed the connection. Restart Feega on it, then try again.';
const SILENT = 'The computer did not answer. Restart Feega on it, then try again.';
const RELAY_MESSAGE_BYTES = 1024 * 1024;
const BASE64_RATIO = 3 / 4;
export const SEALED_PLAIN_LIMIT = Math.floor((RELAY_MESSAGE_BYTES - SEALED_PREFIX.length) * BASE64_RATIO) - SEALED_OVERHEAD_BYTES;
const STOPS_THE_SEARCH = new Set(['unknown-device', 'removed', 'bad-proof', 'bad-token', 'bad-key', Refusal.HostTooOld]);

const NATIVE = 'ReactNative';

const addsCookies = (): boolean => globalThis.navigator?.product === NATIVE;

const headersOf = ({ headers }: SocketTarget): Record<string, string> | undefined => {
  if (!headers || !addsCookies()) {
    return headers;
  }
  const { cookie: _sentByThePhone, ...rest } = headers;

  return rest;
};

export async function openSocket(target: SocketTarget): Promise<HostLink> {
  let failure: Error = new Error(UNREACHABLE);
  for (const url of [target.url, ...(target.alternates ?? [])]) {
    try {
      return await openOne(target, url);
    } catch (error) {
      if ((error instanceof PairingLost && STOPS_THE_SEARCH.has(error.reason)) || error instanceof OwnerRefused) {
        throw error;
      }

      failure = error as Error;
    }
  }

  throw failure;
}

function openOne(target: SocketTarget, url: string): Promise<HostLink & { acks?: boolean }> {
  return new Promise((resolve, reject) => {
    const Socket = WebSocket as unknown as new (url: string, protocols?: string[] | null, options?: { headers?: Record<string, string> }) => WebSocket;
    const headers = headersOf(target);
    const socket = new Socket(url, null, headers ? { headers } : undefined);
    const handlers = new Set<(message: Wire) => void>();
    const closers = new Set<() => void>();
    let shut = false;
    let opened = false;
    let reached = false;
    let lastHeard = Date.now();
    let beat: ReturnType<typeof setInterval> | null = null;

    const sealed = target.seal ? sealedSocket(socket as unknown as SealableSocket, target.seal) : null;
    const joined = partsJoiner();
    const owed: (string | undefined)[] = [];
    const settle = (chat?: string) => {
      const at = chat === undefined ? 0 : owed.indexOf(chat);
      at >= 0 && owed.splice(at, 1);
    };
    const write = (message: Wire) => {
      message.kind === HEAVY_ASK && owed.push(message.chat);
      (sealed ?? socket).send(JSON.stringify(message));
    };
    const silentFor = () => (owed.length ? HEAVY_SILENT_MS : SILENT_DROP_MS);

    const stop = () => {
      beat && clearInterval(beat);
      clearTimeout(timeout);
    };

    const startBeat = () => {
      beat && clearInterval(beat);
      beat = setInterval(() => (Date.now() - lastHeard >= silentFor() ? drop(Dropped.Silent) : write({ kind: 'phone-ping' })), HEARTBEAT_MS);
    };

    const watching = (on: boolean) => {
      if (shut || !opened) {
        return;
      }

      if (!on) {
        beat && clearInterval(beat);
        beat = null;

        return;
      }

      const askedAt = lastHeard;
      let answered = false;
      const hear = listen(() => (answered = true));
      startBeat();
      write({ kind: 'phone-ping' });
      setTimeout(() => (hear(), !answered && lastHeard === askedAt && !owed.length && !shut && drop(Dropped.NoPong)), CHECK_MS);
    };

    const onClose = (closing?: Closing, why = '') => {
      if (shut) {
        return;
      }

      shut = true;
      stop();
      phoneLink.note('closed', why || `code ${closing?.code ?? 'unknown'}`);
      const refusal = sealed?.refusal?.();
      opened ? closers.forEach((handle) => handle()) : reject(refusal ? new PairingLost(refusal) : new Error(reached ? HUNG_UP : UNREACHABLE));
    };

    const drop = (why: Dropped = Dropped.Asked) => {
      socket.close();
      onClose(undefined, why);
    };

    const onMessage = (event: Event) => {
      lastHeard = Date.now();
      try {
        const message = joined(JSON.parse(String(event.data)) as Wire);
        if (!message) {
          return;
        }

        message.kind === HEAVY_ANSWER && settle(message.chat);
        message.kind === HEAVY_REFUSAL && message.of === HEAVY_ASK && settle(message.chat);
        handlers.forEach((handle) => handle(message));
      } catch {
        return;
      }
    };

    const listen = (handle: (message: Wire) => void) => (handlers.add(handle), () => void handlers.delete(handle));

    const link = (): HostLink & { acks?: boolean } => ({
      send: write,
      listen,
      close: () => drop(),
      watching,
      acks: target.acks === true || target.phone !== undefined || target.owner !== undefined,
      ...(target.owner && target.seal && { limit: SEALED_PLAIN_LIMIT }),
      closed: (handle) => {
        if (shut) {
          handle();
          return () => undefined;
        }

        closers.add(handle);

        return () => void closers.delete(handle);
      }
    });

    const timeout = setTimeout(() => {
      shut = true;
      socket.close();
      reject(new Error(reached ? SILENT : SLOW));
    }, CONNECT_TIMEOUT_MS);

    const onOpen = async () => {
      reached = true;
      clearTimeout(timeout);
      if (target.owner) {
        try {
          const { deviceId } = await claimOwner(target.owner.grant, { say: write, listen }, { device: target.owner.device });
          target.owner.claimed?.(deviceId);
          stop();
          opened = true;
          startBeat();
          resolve(link());
        } catch (error) {
          shut = true;
          stop();
          socket.close();
          reject(error);
        }

        return;
      }
      if (!target.phone) {
        stop();
        opened = true;
        resolve(link());

        return;
      }

      try {
        const authed = await handshake(target.phone.auth, { say: write, listen });
        stop();
        opened = true;
        target.phone.done(authed, url);
        startBeat();
        resolve(link());
      } catch (error) {
        shut = true;
        stop();
        socket.close();
        reject(error);
      }
    };

    socket.onerror = () => {
      if (opened) {
        return;
      }

      shut = true;
      stop();
      reject(new Error(reached ? HUNG_UP : UNREACHABLE));
    };

    if (sealed) {
      socket.addEventListener('open', () => (reached = true));
      sealed.addEventListener('message', onMessage);
      sealed.addEventListener('close', onClose);
      sealed.addEventListener('open', () => void onOpen());

      return;
    }

    socket.onmessage = onMessage;
    socket.onclose = onClose;
    socket.onopen = () => void onOpen();
  });
}
