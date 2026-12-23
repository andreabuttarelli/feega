import { watch as nodeWatch } from 'node:fs';
import { sep } from 'node:path';

const NOT_WORK = /(^|\/)(\.git|node_modules|dist|build|coverage|\.next|\.nuxt|\.svelte-kit|\.output)(\/|$)/;

export const isWork = (path: string): boolean => !NOT_WORK.test(path.split(sep).join('/'));

export function watchWork(root: string, changed: () => void): { dispose: () => void } {
  try {
    const handle = nodeWatch(root, { recursive: true, persistent: false }, (_event, name) => {
      if (name && isWork(String(name))) {
        changed();
      }
    });
    handle.on('error', () => undefined);

    return { dispose: () => handle.close() };
  } catch {
    return { dispose: () => undefined };
  }
}
