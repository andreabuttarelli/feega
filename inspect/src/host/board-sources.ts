import { posix } from 'node:path';
import { BOARDS_DIR } from '../../../packages/boards/src/model';
import type { Sources } from '../../../packages/boards/src/files';
import { containedRead } from './share/contained-files';

const SOURCE_MAX_CHARS = 512 * 1024;

type Options = { root: () => string; read: (path: string) => Promise<string | null>; ignored: (path: string) => Promise<boolean> };

export function boardSources({ root, read, ignored }: Options): Sources {
  return containedRead(root, async (asked) => {
    const path = posix.normalize(asked);

    if (!path.startsWith(`${BOARDS_DIR}/`) && (await ignored(path))) {
      return null;
    }

    const text = await read(path);

    return text !== null && text.length <= SOURCE_MAX_CHARS ? text : null;
  });
}
