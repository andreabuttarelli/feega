import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseComponent } from './component';
import { BOARDS_DIR, ItemKind, type Item } from './model';
import { PICTURED_KINDS, PICTURES_DIR, pictureFileOf, stampOfFile, type SavedShot } from './saved-picture';

const STAMP_LENGTH = 12;
const DATA_PREFIX = 'data:image/webp;base64,';
const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

const folderOf = (root: string, board: string): string => join(root, BOARDS_DIR, board, PICTURES_DIR);

const filesIn = (folder: string): Promise<string[]> => readdir(folder).catch(() => []);

const filesOf = (files: string[], id: string): string[] => files.filter((file) => stampOfFile(file, id) !== null);

async function componentSourceOf(root: string, item: Item): Promise<string> {
  const spec = item.kind === ItemKind.Component ? parseComponent(item.content) : null;

  return spec ? readFile(join(root, spec.file), 'utf8').catch(() => '') : '';
}

export const stampFor = (item: Item, componentSource: string): string => createHash('sha1').update(JSON.stringify([item.content, componentSource, item.w, item.h])).digest('hex').slice(0, STAMP_LENGTH);

const stampOf = async (root: string, item: Item): Promise<string> => stampFor(item, await componentSourceOf(root, item));

async function shotIn(root: string, board: string, files: string[], item: Item): Promise<SavedShot> {
  const stamp = await stampOf(root, item);
  const current = pictureFileOf(item.id, stamp);
  const file = files.includes(current) ? current : filesOf(files, item.id)[0];
  const bytes = file ? await readFile(join(folderOf(root, board), file)).catch(() => null) : null;

  return { stamp, picture: bytes && `${DATA_PREFIX}${bytes.toString('base64')}`, older: Boolean(bytes) && file !== current };
}

export async function savedShots(root: string, board: string, items: Item[]): Promise<Record<string, SavedShot>> {
  const files = await filesIn(folderOf(root, board));
  const pictured = items.filter((item) => PICTURED_KINDS.has(item.kind));
  const shots = await Promise.all(pictured.map(async (item) => [item.id, await shotIn(root, board, files, item)] as const));

  return Object.fromEntries(shots);
}

export async function savePicture(root: string, board: string, item: Item, stamp: string, webp: string): Promise<void> {
  const bytes = Buffer.from(webp.slice(DATA_PREFIX.length), 'base64');
  if (!webp.startsWith(DATA_PREFIX) || bytes.length > MAX_PICTURE_BYTES || stamp !== (await stampOf(root, item))) {
    return;
  }
  const folder = folderOf(root, board);
  const name = pictureFileOf(item.id, stamp);
  const files = await filesIn(folder);
  if (files.includes(name)) {
    return;
  }
  await mkdir(folder, { recursive: true });
  const temp = join(folder, `${name}.${process.pid}.tmp`);
  await writeFile(temp, bytes);
  await rename(temp, join(folder, name));
  await Promise.all(filesOf(files, item.id).map((old) => rm(join(folder, old), { force: true })));
}

export async function forgetPictures(root: string, board: string, ids: string[]): Promise<void> {
  const folder = folderOf(root, board);
  const files = await filesIn(folder);
  await Promise.all(ids.flatMap((id) => filesOf(files, id)).map((file) => rm(join(folder, file), { force: true })));
}
