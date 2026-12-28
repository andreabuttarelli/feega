import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DEFAULT_FEEGO, isDefaultFeego, parseFeego, type FeegoLook } from '../../../../packages/faces/src';

export const FACE_FILE = join('.feega', 'face.json');

export function faceStore(root: () => string) {
  const file = () => join(root(), FACE_FILE);

  return {
    async load(): Promise<FeegoLook> {
      const text = await readFile(file(), 'utf8').catch(() => null);
      if (text === null) {
        return DEFAULT_FEEGO;
      }

      try {
        return parseFeego(JSON.parse(text));
      } catch {
        return DEFAULT_FEEGO;
      }
    },

    async save(look: FeegoLook): Promise<void> {
      if (isDefaultFeego(look)) {
        await rm(file(), { force: true });

        return;
      }

      await mkdir(dirname(file()), { recursive: true });
      await writeFile(file(), `${JSON.stringify(parseFeego(look), null, 2)}\n`);
    }
  };
}
