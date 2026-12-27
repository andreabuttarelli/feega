import type { ServerResponse } from 'node:http';
import { pipeline, type Readable } from 'node:stream';
import { readsAhead } from './app-request';

const LOOK_EVERY_MS = 250;
const BUN_HANDLE = 'handle';

function pageGone(to: ServerResponse): boolean {
  const key = Object.getOwnPropertySymbols(to).find(({ description }) => description === BUN_HANDLE);
  const handle = key && (to as unknown as Record<symbol, { aborted?: boolean } | undefined>)[key];

  return handle?.aborted === true;
}

export function whenGone(to: ServerResponse, act: () => void) {
  if (!readsAhead) {
    to.on('close', () => to.writableEnded || act());
    return;
  }
  const look = setInterval(() => {
    if (to.writableEnded) {
      clearInterval(look);
      return;
    }
    if (to.destroyed || pageGone(to)) {
      clearInterval(look);
      act();
    }
  }, LOOK_EVERY_MS);
}

const roomIn = (to: ServerResponse) =>
  new Promise<void>((resolve) => {
    const settle = () => {
      clearInterval(look);
      to.off('drain', settle);
      resolve();
    };
    const look = setInterval(() => to.writableNeedDrain || settle(), LOOK_EVERY_MS);
    to.once('drain', settle);
  });

async function relayPaced(from: Readable, to: ServerResponse) {
  const look = setInterval(() => pageGone(to) && from.destroy(new Error('the page is gone')), LOOK_EVERY_MS);
  try {
    for await (const chunk of from) {
      if (!to.write(chunk) && to.writableNeedDrain) {
        await roomIn(to);
      }
    }
    to.end();
  } catch {
    to.destroy();
  } finally {
    clearInterval(look);
  }
}

export function relayBody(from: Readable, to: ServerResponse) {
  if (readsAhead) {
    void relayPaced(from, to);
    return;
  }
  pipeline(from, to, () => undefined);
}
