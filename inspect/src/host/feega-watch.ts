import { watch } from 'node:fs';
import { sep } from 'node:path';
import { isCrowded } from './crowded';
import type { Watch } from './file-watch';

const SETTLE_MS = 120;
const WALKS_TO_WATCH = process.platform === 'linux';

export const watchFeega = (inside: (name: string) => boolean): Watch => (root, changed) => {
  let timer: NodeJS.Timeout | undefined;
  try {
    const handle = watch(root, { recursive: !WALKS_TO_WATCH || !isCrowded(root), persistent: false }, (_, name) => {
      if (!name || !inside(String(name).split(sep).join('/'))) {
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(changed, SETTLE_MS);
    });
    handle.on('error', () => undefined);

    return { dispose: () => (clearTimeout(timer), handle.close()) };
  } catch {
    return { dispose: () => undefined };
  }
};
