import { existsSync, realpathSync, watch, type FSWatcher } from 'node:fs';
import { join } from 'node:path';

const SETTLE_MS = 500;
const FEEGA_DIR = '.feega';
const CHATS_DIR = join(FEEGA_DIR, 'chats');
const INDEX_FILE = 'index.json';

type Target = { path: string; name: string };
type Watching = Target & { watcher: FSWatcher };

const rootOf = (dir: string): string | null => {
  try {
    return realpathSync(dir);
  } catch {
    return null;
  }
};

const targetOf = (root: string): Target => {
  const chats = join(root, CHATS_DIR);
  if (existsSync(chats)) {
    return { path: chats, name: INDEX_FILE };
  }
  const feega = join(root, FEEGA_DIR);
  if (existsSync(feega)) {
    return { path: feega, name: 'chats' };
  }

  return { path: root, name: FEEGA_DIR };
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
    const wanted = new Map<string, Target>();
    for (const dir of next) {
      const root = rootOf(dir);
      if (!root) {
        continue;
      }
      const target = targetOf(root);
      wanted.set(target.path, target);
    }
    for (const watching of [...watchers.values()]) {
      if (!wanted.has(watching.path)) {
        close(watching);
      }
    }
    for (const target of wanted.values()) {
      if (watchers.has(target.path)) {
        continue;
      }
      try {
        const watcher = watch(target.path, { persistent: false }, (_event, name) => {
          if (name !== target.name) {
            return;
          }
          settle();
        });
        const watching = { ...target, watcher };
        watcher.on('error', () => {
          close(watching);
          settle();
        });
        watcher.unref?.();
        watchers.set(target.path, watching);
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
