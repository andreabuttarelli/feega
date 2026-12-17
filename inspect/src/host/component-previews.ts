import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type PreviewStore = { read: (key: string) => Promise<string | null>; write: (key: string, png: string) => Promise<void> };

export type CachedPreview = { file: string; png: string };

type Props = { root: string; store: PreviewStore; format?: number };

export const PREVIEW_FORMAT = 2;

const CACHE_DIR = join('.feega', 'cache', 'component-previews');
const KEY_LENGTH = 24;

export function memoryPreviewStore(): PreviewStore {
  const held = new Map<string, string>();

  return {
    read: async (key) => held.get(key) ?? null,
    write: async (key, png) => void held.set(key, png)
  };
}

export function diskPreviewStore(root: string): PreviewStore {
  const pathOf = (key: string) => join(root, CACHE_DIR, `${key}.png.b64`);

  return {
    read: (key) => readFile(pathOf(key), 'utf8').catch(() => null),
    write: async (key, png) => {
      await mkdir(join(root, CACHE_DIR), { recursive: true });
      await writeFile(pathOf(key), png);
    }
  };
}

export function componentPreviews({ root, store, format = PREVIEW_FORMAT }: Props) {
  const keyOf = async (file: string): Promise<string | null> => {
    const info = await stat(join(root, file)).catch(() => null);

    return info ? createHash('sha1').update(`${format}:${file}:${info.mtimeMs}`).digest('hex').slice(0, KEY_LENGTH) : null;
  };

  return {
    cached: async (files: string[]): Promise<CachedPreview[]> => {
      const found = await Promise.all(
        files.map(async (file) => {
          const key = await keyOf(file);
          const png = key ? await store.read(key) : null;

          return png ? { file, png } : null;
        })
      );

      return found.filter((preview) => preview !== null);
    },
    save: async (file: string, png: string) => {
      const key = await keyOf(file);
      key && (await store.write(key, png));
    }
  };
}
