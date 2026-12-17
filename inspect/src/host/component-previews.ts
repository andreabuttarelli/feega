import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type PreviewStore = { read: (key: string) => Promise<string | null>; write: (key: string, png: string) => Promise<void> };

export type PreviewVariant = { label: string; props: Record<string, unknown> };

export type CachedPreview = { file: string; png: string; variants: PreviewVariant[]; shots: Record<string, string> };

type Props = { root: string; store: PreviewStore; format?: number };

export const PREVIEW_FORMAT = 5;

const CACHE_DIR = join('.feega', 'cache', 'component-previews');
const KEY_LENGTH = 24;
const VARIANTS_SUFFIX = 'variants';

const hashOf = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, KEY_LENGTH);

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

    return info ? hashOf(`${format}:${file}:${info.mtimeMs}`) : null;
  };

  const variantKey = (key: string, label: string) => `${key}-v-${hashOf(label)}`;

  const variantsOf = async (key: string): Promise<PreviewVariant[]> => JSON.parse((await store.read(`${key}-${VARIANTS_SUFFIX}`)) ?? '[]');

  async function entryOf(file: string): Promise<CachedPreview | null> {
    const key = await keyOf(file);
    const png = key ? await store.read(key) : null;
    if (!key || !png) {
      return null;
    }
    const variants = await variantsOf(key);
    const shown = await Promise.all(variants.map(async ({ label }) => [label, await store.read(variantKey(key, label))] as const));

    return { file, png, variants, shots: Object.fromEntries(shown.filter(([, shot]) => shot !== null)) as Record<string, string> };
  }

  return {
    cached: async (files: string[]): Promise<CachedPreview[]> => (await Promise.all(files.map(entryOf))).filter((entry) => entry !== null),
    save: async (file: string, png: string, variants: PreviewVariant[]) => {
      const key = await keyOf(file);
      if (!key) {
        return;
      }
      await store.write(key, png);
      await store.write(`${key}-${VARIANTS_SUFFIX}`, JSON.stringify(variants));
    },
    saveVariant: async (file: string, label: string, png: string) => {
      const key = await keyOf(file);
      key && (await store.write(variantKey(key, label), png));
    }
  };
}
