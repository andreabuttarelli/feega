import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { dirname } from 'node:path';

export const PREVIEW_ORIGIN_FIRST = 24_100;
export const PREVIEW_ORIGIN_COUNT = 500;
const LOOPBACK = '127.0.0.1';
const RESTART_RETRIES = 5;
const RESTART_WAIT_MS = 120;
const OWN_SERVER_RETRIES = 50;

type Ports = Record<string, number>;

export type OriginBook = { read: () => Promise<Ports>; write: (ports: Ports) => Promise<void> };

type Deps = {
  book: OriginBook;
  free: (port: number) => Promise<boolean>;
  log: (line: string) => void;
  first?: number;
  count?: number;
  retries?: number;
  wait?: (ms: number) => Promise<void>;
};

export type OriginPorts = { portFor: (key: string) => Promise<number | null> };

export const bindable = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, LOOPBACK, () => probe.close(() => resolve(true)));
  });

export const fileOrigins = (path: string): OriginBook => ({
  read: async () => {
    const parsed = await readFile(path, 'utf8').then(JSON.parse, () => ({}));

    return parsed !== null && typeof parsed === 'object' ? parsed : {};
  },
  write: async (ports) => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(`${path}.tmp`, JSON.stringify(ports, null, 2));
    await rename(`${path}.tmp`, path);
  }
});

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function originPorts({ book, free, log, first = PREVIEW_ORIGIN_FIRST, count = PREVIEW_ORIGIN_COUNT, retries = RESTART_RETRIES, wait = pause }: Deps): OriginPorts {
  const lent = new Set<number>();
  let queue: Promise<unknown> = Promise.resolve();

  async function remembered(port: number): Promise<boolean> {
    const patience = lent.has(port) ? Math.max(retries, OWN_SERVER_RETRIES) : retries;
    for (let attempt = 0; attempt <= patience; attempt++) {
      if (await free(port)) {
        return true;
      }
      await wait(RESTART_WAIT_MS);
    }

    return false;
  }

  async function unreserved(reserved: Set<number>): Promise<number | null> {
    for (let port = first; port < first + count; port++) {
      if (!reserved.has(port) && !lent.has(port) && (await free(port))) {
        return port;
      }
    }

    return null;
  }

  async function claim(key: string): Promise<number | null> {
    const ports = await book.read();
    const saved = ports[key];
    const mine = saved !== undefined && saved >= first && saved < first + count ? saved : undefined;
    if (mine !== undefined && (await remembered(mine))) {
      lent.add(mine);

      return mine;
    }

    const port = await unreserved(new Set(Object.values(ports)));
    if (port === null) {
      log(`feega: every preview port in ${first}-${first + count - 1} is reserved or busy, so this preview gets a random port and its saved page data will not carry over\n`);

      return null;
    }
    lent.add(port);
    if (mine === undefined) {
      await book.write({ ...ports, [key]: port });

      return port;
    }
    log(`feega: port ${mine} is taken by another program, so this preview uses ${port} for now and its saved page data starts empty\n`);

    return port;
  }

  return {
    portFor(key) {
      const next = queue.then(() => claim(key));
      queue = next.catch(() => undefined);

      return next;
    }
  };
}
