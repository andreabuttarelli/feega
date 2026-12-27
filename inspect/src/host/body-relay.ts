import type { ServerResponse } from 'node:http';
import { pipeline, type Readable } from 'node:stream';
import { readsAhead } from './app-request';

const LOOK_EVERY_MS = 250;

enum Room {
  Made = 'made',
  PageGone = 'page-gone'
}

const roomIn = (to: ServerResponse) =>
  new Promise<Room>((resolve) => {
    const settle = (room: Room) => {
      clearInterval(look);
      to.off('drain', made);
      resolve(room);
    };
    const made = () => settle(Room.Made);
    const look = setInterval(() => to.writableNeedDrain || settle(Room.PageGone), LOOK_EVERY_MS);
    to.once('drain', made);
  });

async function relayPaced(from: Readable, to: ServerResponse) {
  try {
    for await (const chunk of from) {
      if (to.write(chunk) || !to.writableNeedDrain) {
        continue;
      }
      if ((await roomIn(to)) === Room.PageGone) {
        break;
      }
    }
    to.end();
  } catch {
    to.destroy();
  }
}

export function relayBody(from: Readable, to: ServerResponse) {
  if (readsAhead) {
    void relayPaced(from, to);
    return;
  }
  pipeline(from, to, () => undefined);
}
