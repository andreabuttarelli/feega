import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, sep } from 'node:path';

const HASH_LENGTH = 24;
const FOLDER = 'flow-pictures';
const TEMP_SUFFIX = '.tmp';
const DATA_URL = /^data:[^;]+;base64,/;

export type PictureImage = { path: string; data: string };

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, HASH_LENGTH);

export function flowPictureCache({ dir, root }: { dir: string; root: string }) {
  const folder = join(dir, hashOf(root), FOLDER);
  const fileOf = (path: string) => {
    const full = normalize(join(folder, path));

    return full.startsWith(folder + sep) ? full : null;
  };

  return {
    async save(images: PictureImage[]): Promise<void> {
      for (const image of images) {
        const file = fileOf(image.path);
        if (!file) {
          continue;
        }
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file + TEMP_SUFFIX, Buffer.from(image.data.replace(DATA_URL, ''), 'base64'));
        await rename(file + TEMP_SUFFIX, file);
      }
    },
    async read(path: string): Promise<Buffer | null> {
      const file = fileOf(path);

      return file ? readFile(file).catch(() => null) : null;
    }
  };
}
