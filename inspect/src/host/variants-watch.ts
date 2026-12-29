import { watch } from 'node:fs';
import { sep } from 'node:path';
import { VARIANTS_DIR } from '../../../packages/source-map/src/variants-store';
import { isCrowded } from './crowded';
import type { Watch } from './file-watch';

const SETTLE_MS = 120;

const inside = (dir: string, name: string) => `${name}${sep}`.startsWith(`${dir}${sep}`);

const nothing = (): boolean => false;

export const watchUnder = (dir: string, skipped: (name: string) => boolean = nothing): Watch => (root, changed) => {
  let timer: NodeJS.Timeout | undefined;
  try {
    const handle = watch(root, { recursive: process.platform !== 'linux' || !isCrowded(root), persistent: false }, (_, name) => {
      if (!name || !inside(dir, String(name)) || skipped(String(name).split(sep).join('/'))) {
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

export const watchVariants = watchUnder(VARIANTS_DIR);
