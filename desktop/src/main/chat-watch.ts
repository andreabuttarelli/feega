import { existsSync, readFileSync, realpathSync, watch, type FSWatcher } from 'node:fs';
import { join } from 'node:path';

const SETTLE_MS = 500;
const WARM_UP_MS = 3000;
const FEEGA_DIR = '.feega';
const CHATS_DIR = join(FEEGA_DIR, 'chats');
const INDEX_FILE = 'index.json';

type Target = { root: string; path: string; name: string };
type Watching = Target & { watcher: FSWatcher; stamp: string };

const rootOf = (dir: string): string | null => {
  try {
    return realpathSync(dir);
  } catch {
    return null;
  }
};

const stampOf = (root: string): string => {
  try {
    return readFileSync(join(root, CHATS_DIR, INDEX_FILE), 'utf8');
  } catch {
    return '';
  }
};

const targetOf = (root: string): Target => {
  const chats = join(root, CHATS_DIR);
  if (existsSync(chats)) {
    return { root, path: chats, name: INDEX_FILE };
  }
  const feega = join(root, FEEGA_DIR);
  if (existsSync(feega)) {
    return { root, path: feega, name: 'chats' };
  }

  return { root, path: root, name: FEEGA_DIR };
};

export function chatWatch(onChange: () => void) {
  const watchers = new Map<string, Watching>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let warmUp: ReturnType<typeof setTimeout> | undefined;
  let dirs: string[] = [];

  const settle = () => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = undefined;
      const before = new Map([...watchers.values()].map((watching) => [watching.root, watching.stamp]));
      sync(dirs);
      let changed = false;
      for (const watching of watchers.values()) {
        const stamp = stampOf(watching.root);
        if (stamp !== (before.get(watching.root) ?? '')) {
          changed = true;
        }
        watching.stamp = stamp;
      }
      if (changed) {
        onChange();
      }
    }, SETTLE_MS);
    timer.unref?.();
  };

  const lookAgain = () => {
    settle();
    clearTimeout(warmUp);
    warmUp = setTimeout(settle, WARM_UP_MS);
    warmUp.unref?.();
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
        const watching = { ...target, watcher, stamp: stampOf(target.root) };
        watcher.on('error', () => {
          close(watching);
          settle();
        });
        watcher.unref?.();
        watchers.set(target.path, watching);
        lookAgain();
      } catch {
        continue;
      }
    }
  }

  const stop = () => {
    clearTimeout(warmUp);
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
