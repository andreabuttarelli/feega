import { Retry, retryOf } from '../../../packages/share-protocol/src/close';

export const RECONNECT_BASE_MS = 500;
export const RECONNECT_MAX_MS = 15_000;
export const CONNECT_LIMIT_MS = 10_000;

const OPEN = 1;

export type SocketLike = {
  readyState: number;
  send: (text: string) => void;
  close?: () => void;
  addEventListener: (type: string, handler: (event: { data?: string; code?: number }) => void) => void;
};

export type LinkState = 'open' | 'closed' | 'ended';

export type Receipts<Out, In> = { idOf: (message: Out) => string | null; tagged: (message: Out, id: string, sent: Sent) => Out; answered: (message: In) => string | null };

export enum Sent {
  First = 'first',
  Again = 'again'
}

type Deps<Out, In> = { connect: () => SocketLike; after: (run: () => void, ms: number) => void; onState: (state: LinkState) => void; receipts?: Receipts<Out, In>; retryMs?: () => number | null };

type Kept<Out> = { message: Out; id: string | null; sent: boolean };

export const backoffMs = (attempt: number): number => Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS);

export function reconnectingLink<Out, In>({ connect, after, onState, receipts, retryMs }: Deps<Out, In>) {
  let kept: Kept<Out>[] = [];
  const handlers: ((message: In) => void)[] = [];
  let socket = connect();
  let attempt = 0;
  let again: (() => void) | null = null;
  let over = false;

  function finish() {
    if (over) {
      return;
    }

    over = true;
    again = null;
    onState('ended');
  }

  function write(current: SocketLike, one: Kept<Out>) {
    current.send(JSON.stringify(one.id === null ? one.message : receipts!.tagged(one.message, one.id, one.sent ? Sent.Again : Sent.First)));
    one.sent = true;
  }

  function tell(handle: (message: In) => void, message: In) {
    try {
      handle(message);
    } catch (error) {
      setTimeout(() => {
        throw error;
      });
    }
  }

  function hear(text: string) {
    const message = JSON.parse(text) as In;
    const answered = receipts?.answered(message) ?? null;
    if (answered !== null) {
      kept = kept.filter(({ id }) => id !== answered);
      return;
    }
    handlers.forEach((handle) => tell(handle, message));
  }

  function lost() {
    onState('closed');
    const reconnect = () => {
      if (again !== reconnect) {
        return;
      }
      again = null;
      socket = connect();
      watch(socket);
    };
    again = reconnect;
    const fixed = retryMs?.() ?? null;
    after(reconnect, fixed !== null ? fixed : backoffMs(attempt++));
  }

  function watch(current: SocketLike) {
    let given = false;
    const limit = setTimeout(() => {
      given = true;
      current.close?.();
      !over && lost();
    }, CONNECT_LIMIT_MS);
    current.addEventListener('open', () => {
      if (given) {
        return;
      }
      clearTimeout(limit);
      attempt = 0;
      onState('open');
      kept.forEach((one) => write(current, one));
      kept = kept.filter(({ id }) => id !== null);
    });
    current.addEventListener('close', (event) => {
      clearTimeout(limit);
      if (over || given) {
        return;
      }
      if (retryOf(event.code) === Retry.No) {
        finish();
        return;
      }
      lost();
    });
    current.addEventListener('message', (event) => !given && hear(String(event.data)));
  }

  watch(socket);

  return {
    send(message: Out) {
      const one = { message, id: receipts?.idOf(message) ?? null, sent: false };
      const open = socket.readyState === OPEN;
      if (!open || one.id !== null) {
        kept.push(one);
      }
      if (open) {
        write(socket, one);
      }
    },
    listen(handle: (message: In) => void) {
      handlers.push(handle);
    },
    hurry() {
      again?.();
    },
    end: finish,
    waiting: () => kept.map(({ message }) => message)
  };
}
