import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DEFAULT_FEEGO, lookForChat, parseFeego, type FeegoLook } from '../../../../packages/faces/src';

export const FACE_FILE = join('.feega', 'face.json');

export function faceStore(root: () => string) {
  const file = () => join(root(), FACE_FILE);

  async function save(look: FeegoLook): Promise<void> {
    await mkdir(dirname(file()), { recursive: true });
    await writeFile(file(), `${JSON.stringify(parseFeego(look), null, 2)}\n`);
  }

  return {
    save,

    async load(): Promise<FeegoLook> {
      const text = await readFile(file(), 'utf8').catch(() => null);
      if (text === null) {
        const born = lookForChat(randomUUID());
        await save(born);

        return born;
      }

      try {
        return parseFeego(JSON.parse(text));
      } catch {
        return DEFAULT_FEEGO;
      }
    }
  };
}
