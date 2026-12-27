import type { IncomingMessage, ServerResponse } from 'node:http';
import { pipeline } from 'node:stream';

const keepsCancelledBodies = 'bun' in process.versions;

export function relayBody(from: IncomingMessage, to: ServerResponse) {
  if (!keepsCancelledBodies) {
    pipeline(from, to, () => undefined);
    return;
  }
  from.on('data', (chunk: Buffer) => to.write(chunk));
  from.on('end', () => to.end());
  from.on('error', () => to.destroy());
}
