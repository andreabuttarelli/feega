import type { HostLink } from './host';
import type { SocketTarget } from './relay';

type Wire = { kind: string; [key: string]: any };

export function openSocket(target: SocketTarget): Promise<HostLink> {
  return new Promise((resolve, reject) => {
    const Socket = WebSocket as unknown as new (url: string, protocols?: string[] | null, options?: { headers?: Record<string, string> }) => WebSocket;
    const socket = new Socket(target.url, null, target.headers ? { headers: target.headers } : undefined);
    const handlers = new Set<(message: Wire) => void>();
    const closers = new Set<() => void>();
    let shut = false;

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(String(event.data)) as Wire;
        handlers.forEach((handle) => handle(message));
      } catch {
        return;
      }
    };
    socket.onerror = () => reject(new Error('Could not reach the computer.'));
    socket.onclose = () => {
      shut = true;
      closers.forEach((handle) => handle());
    };
    socket.onopen = () =>
      resolve({
        send: (message) => socket.send(JSON.stringify(message)),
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
  });
}
