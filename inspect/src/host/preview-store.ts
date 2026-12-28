import { createHash } from 'node:crypto';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { KEEP_PREVIEWS, PREVIEW_DIR, oldest } from '../agents/preview';

const PROJECT_HASH_CHARS = 12;

export const previewDirOf = (home: string, root: string): string => join(home, PREVIEW_DIR, createHash('sha1').update(root).digest('hex').slice(0, PROJECT_HASH_CHARS));

export async function savePreview(dir: string, name: string, base64: string): Promise<string> {
  await mkdir(dir, { recursive: true });
  const path = join(dir, name);
  await writeFile(path, Buffer.from(base64, 'base64'));
  await Promise.all(oldest(await readdir(dir), KEEP_PREVIEWS).map((old) => rm(join(dir, old), { force: true })));

  return path;
}
