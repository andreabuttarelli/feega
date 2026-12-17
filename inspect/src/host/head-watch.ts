import { readFileSync, statSync, watch as nodeWatch } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

export const HEAD_MARKER = '.git/HEAD';

const HEAD_FILE = 'HEAD';
const GITDIR_PREFIX = 'gitdir:';
const SETTLE_MS = 100;
const NO_WATCH = { dispose: () => undefined };

function gitDirOf(root: string): string | null {
  const dot = join(root, '.git');
  try {
    if (statSync(dot).isDirectory()) {
      return dot;
    }
    const target = readFileSync(dot, 'utf8').trim();
    if (!target.startsWith(GITDIR_PREFIX)) {
      return null;
    }
    const path = target.slice(GITDIR_PREFIX.length).trim();

    return isAbsolute(path) ? path : resolve(root, path);
  } catch {
    return null;
  }
}

export function watchHead(root: string, moved: () => void) {
  const dir = gitDirOf(root);
  if (!dir) {
    return NO_WATCH;
  }
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handle = nodeWatch(dir, { persistent: false }, (_event, name) => {
      if (String(name) === HEAD_FILE) {
        clearTimeout(timer);
        timer = setTimeout(moved, SETTLE_MS);
      }
    });
    handle.on('error', () => undefined);

    return { dispose: () => (clearTimeout(timer), handle.close()) };
  } catch {
    return NO_WATCH;
  }
}
