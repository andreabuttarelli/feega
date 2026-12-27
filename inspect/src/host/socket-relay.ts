import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';

const PROTOCOL = 'sec-websocket-protocol';
const HANDSHAKE = new Set(['host', 'connection', 'upgrade', 'sec-websocket-key', 'sec-websocket-version', 'sec-websocket-extensions', PROTOCOL]);
const NO_CODE = 1005;
const CUT_OFF = 1006;
export const MAX_WAITING_BYTES = 64 * 1024 * 1024;

const protocolsOf = (headers: IncomingHttpHeaders) => (headers[PROTOCOL] ?? '').split(',').map((name) => name.trim()).filter(Boolean);

const sentOn = (headers: IncomingHttpHeaders) => Object.fromEntries(Object.entries(headers).filter(([name]) => !HANDSHAKE.has(name))) as Record<string, string>;

function end(socket: WebSocket, code: number, reason: Buffer) {
  if (code === CUT_OFF) {
    socket.terminate();
    return;
  }
  code === NO_CODE ? socket.close() : socket.close(code, reason);
}

function carry(from: WebSocket, to: WebSocket) {
  from.on('message', (data, isBinary) => {
    if (to.readyState !== WebSocket.OPEN) {
      return;
    }
    if (to.bufferedAmount > MAX_WAITING_BYTES) {
      to.terminate();
      return;
    }
    to.send(data, { binary: isBinary });
  });
  from.on('close', (code, reason) => end(to, code, reason));
}

export function relaySocket(app: URL, headers: IncomingHttpHeaders, req: IncomingMessage, socket: Duplex, head: Buffer) {
  const address = `${app.protocol === 'https:' ? 'wss' : 'ws'}://${app.host}${req.url}`;
  const upstream = new WebSocket(address, protocolsOf(headers), { headers: sentOn(headers), perMessageDeflate: false });
  const cut = () => upstream.terminate();
  const refuse = () => socket.destroy();
  socket.on('error', cut);
  socket.on('close', cut);
  upstream.on('error', refuse);
  upstream.on('open', () => {
    const pages = new WebSocketServer({ noServer: true, perMessageDeflate: false, handleProtocols: () => upstream.protocol || false });
    pages.handleUpgrade(req, socket, head, (page) => {
      socket.off('close', cut);
      upstream.off('error', refuse);
      upstream.on('error', () => page.terminate());
      page.on('error', cut);
      carry(upstream, page);
      carry(page, upstream);
    });
  });
}
