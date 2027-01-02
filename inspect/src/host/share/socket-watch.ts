import type WebSocket from 'ws';

export function watchSocket(socket: WebSocket, everyMs: number, silent: () => void): void {
  let heard = false;
  const hear = () => void (heard = true);

  const timer = setInterval(() => {
    if (!heard || socket.readyState !== socket.OPEN) {
      clearInterval(timer);
      socket.terminate();
      silent();

      return;
    }

    heard = false;
    socket.ping();
  }, everyMs);
  timer.unref();

  socket.on('open', hear);
  socket.on('message', hear);
  socket.on('pong', hear);
  socket.on('unexpected-response', () => clearInterval(timer));
  socket.on('close', () => clearInterval(timer));
}
