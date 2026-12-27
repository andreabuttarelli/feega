import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, sep } from 'node:path';
import type { StepBox } from './flow-record';

const HASH_LENGTH = 24;
const FOLDER = 'flow-pictures';
const TEMP_SUFFIX = '.tmp';
const DATA_URL = /^data:[^;]+;base64,/;
const BOX_SUFFIX = '.box.json';

export type PictureImage = { path: string; data: string };

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, HASH_LENGTH);

export function flowPictureCache({ dir, root }: { dir: string; root: string }) {
  const folder = join(dir, hashOf(root), FOLDER);
  const fileOf = (path: string) => {
    const full = normalize(join(folder, path));

    return full.startsWith(folder + sep) ? full : null;
  };

  const put = async (file: string, content: Buffer | string) => {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file + TEMP_SUFFIX, content);
    await rename(file + TEMP_SUFFIX, file);
  };

  return {
    async save(images: PictureImage[]): Promise<void> {
      for (const image of images) {
        const file = fileOf(image.path);
        if (!file) {
          continue;
        }
        await put(file, Buffer.from(image.data.replace(DATA_URL, ''), 'base64'));
      }
    },
    async saveBoxes(steps: { image: string; box: StepBox | null; lost?: boolean }[]): Promise<void> {
      for (const { image, box, lost } of steps) {
        const file = image ? fileOf(image + BOX_SUFFIX) : null;
        if (file) {
          await (box || lost ? put(file, JSON.stringify(box)) : rm(file, { force: true }));
        }
      }
    },
    async box(image: string): Promise<StepBox | null | undefined> {
      const file = fileOf(image + BOX_SUFFIX);

      return file ? readFile(file, 'utf8').then((text) => JSON.parse(text) as StepBox | null, () => undefined) : undefined;
    },
    async read(path: string): Promise<Buffer | null> {
      const file = fileOf(path);

      return file ? readFile(file).catch(() => null) : null;
    }
  };
}
