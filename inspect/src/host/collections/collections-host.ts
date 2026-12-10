import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { detectCollections } from '../../../../packages/md-collections/src/detect';
import { entriesOf, newEntry } from '../../../../packages/md-collections/src/entries';
import { isContentFile } from '../../../../packages/md-collections/src/paths';
import { EntryOp, type CollectionView, type Collection, type EntryAsk, type EntryReply, type ProjectFiles } from '../../../../packages/md-collections/src/types';
import { filesIn } from '../wiring';

type Saved = { ok: true; url: string } | { ok: false; reason: string };

type Deps = {
  root: () => string;
  appRoot: () => string;
  today: () => string;
  saveImage: (appRoot: string, name: string, bytes: Uint8Array) => Promise<Saved>;
};

const OUTSIDE = 'This file is not part of a content collection';
const EXISTS = 'A file with this name already exists';
const NO_COLLECTION = 'This collection no longer exists';

const refused = (reason: string): EntryReply => ({ ok: false, reason });

const clean = (path: string): boolean => !path.split('/').includes('..') && !path.startsWith('/');

export function collectionsHost({ root, appRoot, today, saveImage }: Deps) {
  async function project(): Promise<{ files: ProjectFiles; collections: Collection[] }> {
    const paths = await filesIn(root());
    const files: ProjectFiles = { paths, read: (path) => readFile(join(root(), path), 'utf8') };

    return { files, collections: await detectCollections(files) };
  }

  const ownerOf = (collections: Collection[], path: string): Collection | undefined => (clean(path) && isContentFile(path) ? collections.find((one) => path.startsWith(`${one.dir}/`)) : undefined);

  async function list(): Promise<CollectionView[]> {
    const { files, collections } = await project();

    return Promise.all(collections.map(async (one) => ({ ...one, entries: await entriesOf(one, files.paths, files.read) })));
  }

  async function create({ collection, title }: Extract<EntryAsk, { op: EntryOp.Create }>): Promise<EntryReply> {
    const { files, collections } = await project();
    const found = collections.find((one) => one.id === collection);
    if (!found) {
      return refused(NO_COLLECTION);
    }
    const made = newEntry(found, title, files.paths, today());
    if (files.paths.includes(made.path)) {
      return refused(EXISTS);
    }
    await mkdir(dirname(join(root(), made.path)), { recursive: true });
    await writeFile(join(root(), made.path), made.text, { flag: 'wx' });

    return { ok: true, path: made.path, text: made.text };
  }

  async function onEntry(path: string, run: (full: string) => Promise<EntryReply>): Promise<EntryReply> {
    const { collections } = await project();

    return ownerOf(collections, path) ? run(join(root(), path)) : refused(OUTSIDE);
  }

  const handlers: { [K in EntryOp]: (ask: Extract<EntryAsk, { op: K }>) => Promise<EntryReply> } = {
    [EntryOp.Read]: ({ path }) => onEntry(path, async (full) => ({ ok: true, text: await readFile(full, 'utf8') })),
    [EntryOp.Write]: ({ path, text }) => onEntry(path, async (full) => (await writeFile(full, text), { ok: true })),
    [EntryOp.Create]: create,
    [EntryOp.Remove]: ({ path }) => onEntry(path, async (full) => (await rm(full), { ok: true })),
    [EntryOp.Upload]: async ({ name, data }) => {
      const saved = await saveImage(appRoot(), name, Buffer.from(data, 'base64'));

      return saved.ok ? { ok: true, url: saved.url } : refused(saved.reason);
    }
  };

  async function answer(ask: EntryAsk): Promise<EntryReply> {
    try {
      return await (handlers[ask.op] as (ask: EntryAsk) => Promise<EntryReply>)(ask);
    } catch (error) {
      return refused((error as Error).message);
    }
  }

  return { list, answer };
}
