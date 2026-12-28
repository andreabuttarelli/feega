import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { VARIANTS_DIR } from '../../../../packages/source-map/src/variants-store';
import { plainName } from '../plain-name';

export const UNDO_DIR = join('.feega', 'proposals-undo');

const RECORD = 'record.json';
const VARIANT_COPY = 'variant';

export type UndoFile = { path: string; before: string | null; after: string };

export const changedSince = (path: string): string => `${path} changed since. Nothing was put back.`;

const dirOf = (root: string, id: string): string => join(root, UNDO_DIR, plainName(id));

export async function keepUndo(root: string, id: string, files: UndoFile[], variant: string | null): Promise<void> {
  const dir = dirOf(root, id);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await writeFile(join(root, UNDO_DIR, '.gitignore'), '*\n');
  await writeFile(join(dir, RECORD), JSON.stringify({ files }));
  if (variant) {
    await cp(join(root, VARIANTS_DIR, plainName(variant)), join(dir, VARIANT_COPY), { recursive: true });
  }
}

export async function readUndo(root: string, id: string): Promise<UndoFile[] | null> {
  const text = await readFile(join(dirOf(root, id), RECORD), 'utf8').catch(() => null);

  return text === null ? null : (JSON.parse(text) as { files: UndoFile[] }).files;
}

export async function restoreVariant(root: string, id: string, variant: string): Promise<void> {
  await cp(join(dirOf(root, id), VARIANT_COPY), join(root, VARIANTS_DIR, plainName(variant)), { recursive: true }).catch(() => undefined);
}

export const dropUndo = (root: string, id: string): Promise<void> => rm(dirOf(root, id), { recursive: true, force: true });
