import type { SealableSocket, SealedSocketOptions } from '../../../packages/share-protocol/src/sealed-socket';
import type { SocketLike } from './socket-link';

const CONNECTING = 0;

type Listener = Parameters<SocketLike['addEventListener']>;

export function sealedSocket(open: () => SealableSocket, options: SealedSocketOptions): SocketLike {
  const listeners: Listener[] = [];
  let inner: SealableSocket | null = null;

  void import('../../../packages/share-protocol/src/sealed-socket').then(
    (seal) => {
      const socket = seal.sealedSocket(open(), options);
      listeners.forEach((listener) => socket.addEventListener(...listener));
      inner = socket;
    },
    () => listeners.forEach(([type, handler]) => type === 'close' && handler({}))
  );

  return {
    get readyState() {
      return inner?.readyState ?? CONNECTING;
    },
    send: (text) => inner?.send(text),
    close: () => inner?.close?.(),
    addEventListener: (type, handler) => (inner ? inner.addEventListener(type, handler) : void listeners.push([type, handler]))
  };
}
