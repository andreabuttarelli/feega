import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { detectCollections } from '../../../../packages/md-collections/src/detect';
import { entriesOf, newEntry, ownsPath } from '../../../../packages/md-collections/src/entries';
import { isContentFile } from '../../../../packages/md-collections/src/paths';
import { EntryOp, type CollectionView, type Collection, type EntryAsk, type EntryReply, type ProjectFiles } from '../../../../packages/md-collections/src/types';
import { containedFull } from '@feega/live-edit/live-ask';
import { filesIn } from '../wiring';

type Saved = { ok: true; url: string } | { ok: false; reason: string };

type Deps = {
  root: () => string;
  appRoot: () => string;
  today: () => string;
  saveImage: (appRoot: string, name: string, bytes: Uint8Array) => Promise<Saved>;
  showImage: (appRoot: string, src: string) => Promise<Saved>;
};

const OUTSIDE = 'This file is not part of a content collection';
const EXISTS = 'A file with this name already exists';
const NO_COLLECTION = 'This collection no longer exists';

const KNOWN_FOR_MS = 10000;

type Project = { files: ProjectFiles; collections: Collection[] };

const LEAVES_PROJECT = 'That entry would be written outside the project';
const refused = (reason: string): EntryReply => ({ ok: false, reason });

const ESCAPING_PATH = /(^|[\\/])\.\.([\\/]|$)|^[\\/]|^[a-zA-Z]:|\\/;

const clean = (path: string): boolean => !ESCAPING_PATH.test(path);

export function collectionsHost({ root, appRoot, today, saveImage, showImage }: Deps) {
  let known: { at: number; project: Promise<Project> } | null = null;

  async function scan(): Promise<Project> {
    const paths = await filesIn(root());
    const files: ProjectFiles = { paths, read: (path) => readFile(join(root(), path), 'utf8') };

    return { files, collections: await detectCollections(files) };
  }

  function project(): Promise<Project> {
    const fresh = scan();
    known = { at: Date.now(), project: fresh };
    fresh.catch(() => (known = null));

    return fresh;
  }

  function remembered(): Promise<Project> {
    return known && Date.now() - known.at < KNOWN_FOR_MS ? known.project : project();
  }

  const ownerOf = (collections: Collection[], path: string): Collection | undefined => (clean(path) && isContentFile(path) ? collections.find((one) => ownsPath(one, path)) : undefined);

  async function list(): Promise<CollectionView[]> {
    const { files, collections } = await project();

    return Promise.all(collections.map(async (one) => ({ ...one, entries: await entriesOf(one, files.paths, files.read) })));
  }

  async function create({ collection, title, locale }: Extract<EntryAsk, { op: EntryOp.Create }>): Promise<EntryReply> {
    const { files, collections } = await project();
    const found = collections.find((one) => one.id === collection);
    if (!found) {
      return refused(NO_COLLECTION);
    }
    const made = newEntry(found, title, files.paths, today(), locale);
    if (files.paths.includes(made.path)) {
      return refused(EXISTS);
    }
    const full = await containedFull(root(), made.path);
    if (!full) {
      return refused(LEAVES_PROJECT);
    }
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, made.text, { flag: 'wx' });

    return { ok: true, path: made.path, text: made.text };
  }

  async function onEntry(path: string, run: (full: string) => Promise<EntryReply>): Promise<EntryReply> {
    const cached = await remembered();
    const owned = ownerOf(cached.collections, path) ?? ownerOf((await project()).collections, path);

    return owned ? run(join(root(), path)) : refused(OUTSIDE);
  }

  const handlers: { [K in EntryOp]: (ask: Extract<EntryAsk, { op: K }>) => Promise<EntryReply> } = {
    [EntryOp.Read]: ({ path }) => onEntry(path, async (full) => ({ ok: true, text: await readFile(full, 'utf8') })),
    [EntryOp.Write]: ({ path, text }) => onEntry(path, async (full) => (await writeFile(full, text), { ok: true })),
    [EntryOp.Create]: create,
    [EntryOp.Remove]: ({ path }) => onEntry(path, async (full) => (await rm(full), { ok: true })),
    [EntryOp.Image]: async ({ src }) => {
      const shown = await showImage(appRoot(), src);

      return shown.ok ? { ok: true, url: shown.url } : refused(shown.reason);
    },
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
