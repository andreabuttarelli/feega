import { watch } from 'node:fs';
import { sep } from 'node:path';
import { VARIANTS_DIR } from '../../../packages/source-map/src/variants-store';
import type { Watch } from './file-watch';

const SETTLE_MS = 120;

const inVariants = (name: string) => `${name}${sep}`.startsWith(`${VARIANTS_DIR}${sep}`) && name !== '.feega';

export const watchVariants: Watch = (root, changed) => {
  let timer: NodeJS.Timeout | undefined;
  try {
    const handle = watch(root, { recursive: true, persistent: false }, (_, name) => {
      if (!name || !inVariants(String(name))) {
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
