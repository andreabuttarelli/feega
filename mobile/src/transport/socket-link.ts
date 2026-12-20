import { sealedSocket, type SealableSocket } from '../seal/sealed-socket';
import type { HostLink } from './host';
import type { SocketTarget } from './relay';

type Wire = { kind: string; [key: string]: any };
type Event = { data?: string };

export function openSocket(target: SocketTarget): Promise<HostLink> {
  return new Promise((resolve, reject) => {
    const Socket = WebSocket as unknown as new (url: string, protocols?: string[] | null, options?: { headers?: Record<string, string> }) => WebSocket;
    const socket = new Socket(target.url, null, target.headers ? { headers: target.headers } : undefined);
    const handlers = new Set<(message: Wire) => void>();
    const closers = new Set<() => void>();
    let shut = false;

    const sealed = target.seal ? sealedSocket(socket as unknown as SealableSocket, target.seal) : null;
    const onMessage = (event: Event) => {
      try {
        const message = JSON.parse(String(event.data)) as Wire;
        handlers.forEach((handle) => handle(message));
      } catch {
        return;
      }
    };
    const onClose = () => {
      shut = true;
      closers.forEach((handle) => handle());
    };
    const onOpen = () => {
      const send = (message: Wire) => (sealed ?? socket).send(JSON.stringify(message));

      resolve({
        send,
        listen: (handle) => (handlers.add(handle), () => void handlers.delete(handle)),
        closed: (handle) => {
          if (shut) {
            handle();
            return () => undefined;
          }

          closers.add(handle);

          return () => void closers.delete(handle);
        }
      });
    };

    socket.onerror = () => reject(new Error('Could not reach the computer.'));

    if (sealed) {
      sealed.addEventListener('message', onMessage);
      sealed.addEventListener('close', onClose);
      sealed.addEventListener('open', onOpen);

      return;
    }

    socket.onmessage = onMessage;
    socket.onclose = onClose;
    socket.onopen = onOpen;
  });
}
