import { existsSync, realpathSync, watch, type FSWatcher } from 'node:fs';
import { join } from 'node:path';

const SETTLE_MS = 500;
const CHATS_DIR = join('.feega', 'chats');
const INDEX_FILE = 'index.json';

type Watching = { watcher: FSWatcher; path: string };

const rootOf = (dir: string): string | null => {
  try {
    return realpathSync(dir);
  } catch {
    return null;
  }
};

const watchPathOf = (root: string): string | null => {
  const chats = join(root, CHATS_DIR);
  const index = join(chats, INDEX_FILE);
  if (existsSync(index)) {
    return index;
  }
  if (existsSync(chats)) {
    return chats;
  }
  const feega = join(root, '.feega');

  return existsSync(feega) ? feega : root;
};

export function chatWatch(onChange: () => void) {
  const watchers = new Map<string, Watching>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirs: string[] = [];

  const settle = () => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = undefined;
      sync(dirs);
      onChange();
    }, SETTLE_MS);
    timer.unref?.();
  };

  const close = (watching: Watching) => {
    watching.watcher.close();
    watchers.delete(watching.path);
  };

  function sync(next: string[]) {
    dirs = next;
    const wanted = new Map<string, string>();
    for (const dir of next) {
      const root = rootOf(dir);
      const path = root ? watchPathOf(root) : null;
      if (path) {
        wanted.set(path, path);
      }
    }
    for (const watching of [...watchers.values()]) {
      if (!wanted.has(watching.path)) {
        close(watching);
      }
    }
    for (const path of wanted.keys()) {
      if (watchers.has(path)) {
        continue;
      }
      try {
        const watcher = watch(path, { persistent: false }, () => settle());
        watcher.on('error', () => undefined);
        watcher.unref?.();
        watchers.set(path, { watcher, path });
      } catch {
        continue;
      }
    }
  }

  const stop = () => {
    for (const watching of [...watchers.values()]) {
      close(watching);
    }
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  return { sync, stop };
}
