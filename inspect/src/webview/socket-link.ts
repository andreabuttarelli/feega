import { Retry, retryOf } from '../../../packages/share-protocol/src/close';

export const RECONNECT_BASE_MS = 500;
export const RECONNECT_MAX_MS = 15_000;

const OPEN = 1;

export type SocketLike = {
  readyState: number;
  send: (text: string) => void;
  addEventListener: (type: string, handler: (event: { data?: string; code?: number }) => void) => void;
};

export type LinkState = 'open' | 'closed' | 'ended';

type Deps = { connect: () => SocketLike; after: (run: () => void, ms: number) => void; onState: (state: LinkState) => void };

export const backoffMs = (attempt: number): number => Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS);

export function reconnectingLink<Out, In>({ connect, after, onState }: Deps) {
  const held: string[] = [];
  const handlers: ((message: In) => void)[] = [];
  let socket = connect();
  let attempt = 0;
  let again: (() => void) | null = null;

  function watch(current: SocketLike) {
    current.addEventListener('open', () => {
      attempt = 0;
      onState('open');
      held.splice(0).forEach((text) => current.send(text));
    });
    current.addEventListener('close', (event) => {
      if (retryOf(event.code) === Retry.No) {
        onState('ended');
        return;
      }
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
      after(reconnect, backoffMs(attempt++));
    });
    current.addEventListener('message', (event) => handlers.forEach((handle) => handle(JSON.parse(String(event.data)) as In)));
  }

  watch(socket);

  return {
    send(message: Out) {
      const text = JSON.stringify(message);
      if (socket.readyState === OPEN) {
        socket.send(text);
        return;
      }
      held.push(text);
    },
    listen(handle: (message: In) => void) {
      handlers.push(handle);
    },
    hurry() {
      again?.();
    }
  };
}
