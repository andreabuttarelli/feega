import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ImageRef, Picture } from './agent-session';
import type { ImageStore } from './ai-chat';

const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const HASH_PATTERN = /^[0-9a-f]{64}$/;
const BASE64 = 'base64';

type Stored = { name: string; hash: string; size: number; at: number };

export type ImageStoreOptions = { dir: string; maxBytes: number };

const nameOf = (ref: ImageRef): string | null => {
  const extension = EXTENSIONS[ref.mimeType];
  return extension && HASH_PATTERN.test(ref.hash) ? `${ref.hash}.${extension}` : null;
};

export function imageStore({ dir, maxBytes }: ImageStoreOptions): ImageStore {
  async function stored(): Promise<Stored[]> {
    const names = await readdir(dir).catch(() => []);
    const found = await Promise.all(
      names.map(async (name) => {
        const info = await stat(join(dir, name)).catch(() => null);
        return info ? { name, hash: name.split('.')[0]!, size: info.size, at: info.mtimeMs } : null;
      })
    );

    return found.filter((file): file is Stored => file !== null);
  }

  const drop = (file: Stored) => unlink(join(dir, file.name)).catch(() => undefined);

  async function save(pictures: Picture[]): Promise<ImageRef[]> {
    await mkdir(dir, { recursive: true });

    return Promise.all(
      pictures.map(async ({ mimeType, data }) => {
        const bytes = Buffer.from(data, BASE64);
        const ref = { hash: createHash('sha256').update(bytes).digest('hex'), mimeType };
        await writeFile(join(dir, nameOf(ref) ?? ''), bytes);

        return ref;
      })
    );
  }

  async function read(ref: ImageRef): Promise<Picture | null> {
    const name = nameOf(ref);
    if (!name) {
      return null;
    }
    const bytes = await readFile(join(dir, name)).catch(() => null);

    return bytes ? { mimeType: ref.mimeType, data: bytes.toString(BASE64) } : null;
  }

  async function release(keep: ImageRef[]) {
    const kept = new Set(keep.map((ref) => ref.hash));
    await Promise.all((await stored()).filter((file) => !kept.has(file.hash)).map(drop));
  }

  async function trim(keep: ImageRef[]) {
    const kept = new Set(keep.map((ref) => ref.hash));
    const files = await stored();
    let total = files.reduce((sum, file) => sum + file.size, 0);
    const oldestFirst = [...files].sort((a, b) => Number(kept.has(a.hash)) - Number(kept.has(b.hash)) || a.at - b.at);

    for (const file of oldestFirst) {
      if (total <= maxBytes) {
        return;
      }
      await drop(file);
      total -= file.size;
    }
  }

  return { save, read, release, trim };
}
