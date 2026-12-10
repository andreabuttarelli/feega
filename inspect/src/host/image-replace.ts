import { attributeWrite } from '@feega/live-edit/attribute-edit';
import { offsetOf, type LiveAt } from '@feega/live-edit/class-patch';
import type { FileChange, ReadFile } from '@feega/live-edit/files';
import { importedImage, importedImageWrite } from '@feega/live-edit/image-import';
import { aspectKept, imageSize } from '@feega/live-edit/image-size';
import { dirname, extname, join, posix } from 'node:path';
import { imageRefusal } from './image-rules';

export type ImageWorld = { read: ReadFile; exists: (path: string) => Promise<boolean>; appDir: string; imagesDir: string };

export type ImageReplaced = { ok: true; changes: FileChange[] } | { ok: false; reason: string };

const ALIAS_FOLDERS: [string, string][] = [
  ['@/', 'src/'],
  ['~/', 'src/'],
  ['$lib/', 'src/lib/']
];

const FALLBACK_STEM = 'image';

const posixDir = (specifier: string) => posix.dirname(specifier.split('?')[0]);

function folderOf(world: ImageWorld, file: string, specifier: string): string | null {
  const alias = ALIAS_FOLDERS.find(([prefix]) => specifier.startsWith(prefix));
  if (alias) {
    return join(world.appDir, alias[1], posixDir(specifier.slice(alias[0].length)));
  }
  return specifier.startsWith('.') ? join(dirname(file), posixDir(specifier)) : null;
}

function stemOf(file: string): string {
  const stem = file.slice(0, file.length - extname(file).length).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return stem || FALLBACK_STEM;
}

async function freeName(world: ImageWorld, folder: string, file: string): Promise<string> {
  const stem = stemOf(file);
  const extension = extname(file).toLowerCase();
  for (let n = 1; ; n++) {
    const name = `${stem}${n === 1 ? '' : `-${n}`}${extension}`;
    if (!(await world.exists(join(folder, name)))) {
      return name;
    }
  }
}

const added = (path: string, bytes: Uint8Array): FileChange => ({ path, before: '', after: Buffer.from(bytes).toString('base64'), encoding: 'base64' });

function withAspect(change: FileChange, at: LiveAt, bytes: Uint8Array): FileChange {
  const size = imageSize(bytes);
  const kept = size ? aspectKept(change.after, offsetOf(change.after, at), size) : null;

  return kept === null ? change : { ...change, after: kept };
}

async function intoImport(world: ImageWorld, at: LiveAt, name: string, bytes: Uint8Array, original: string): Promise<ImageReplaced> {
  const folder = folderOf(world, at.file, original);
  if (folder === null) {
    return { ok: false, reason: `${original} is a package import: replace the file there` };
  }
  const chosen = await freeName(world, folder, name);
  const specifier = `${posixDir(original)}/${chosen}`;
  const text = await importedImageWrite(world.read, at, specifier);

  return text.ok ? { ok: true, changes: [added(join(folder, chosen), bytes), withAspect(text.change, at, bytes)] } : text;
}

async function intoPublic(world: ImageWorld, at: LiveAt, name: string, bytes: Uint8Array): Promise<ImageReplaced> {
  const chosen = await freeName(world, world.imagesDir, name);
  const written = await attributeWrite(world.read, at, 'src', `/${posix.basename(world.imagesDir)}/${chosen}`);
  if (!written.ok) {
    return written;
  }

  return { ok: true, changes: [added(join(world.imagesDir, chosen), bytes), withAspect(written.change, at, bytes)] };
}

export async function imageReplace(world: ImageWorld, at: LiveAt, name: string, bytes: Uint8Array): Promise<ImageReplaced> {
  const refusal = imageRefusal(name, bytes.length);
  if (refusal) {
    return { ok: false, reason: refusal };
  }
  const imported = await importedImage(world.read, at);
  return imported ? intoImport(world, at, name, bytes, imported.specifier) : intoPublic(world, at, name, bytes);
}
