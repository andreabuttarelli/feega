import { detectCollections } from '@feega/md-collections/detect';
import { entriesOf, newEntry } from '@feega/md-collections/entries';
import { isContentFile } from '@feega/md-collections/paths';
import type { Collection, CollectionView, ProjectFiles } from '@feega/md-collections/types';
import { MAX_FILE_BYTES } from '@feega/site-text/kinds';
import { clearEntryDrafts, DraftOp, putEntryDraft, type EntryDraft, type EntryDraftWho } from './entry-drafts';
import type { SiteHub } from './repo-port';
import { underRoot, withinRoot } from './repo-port';
import type { Site } from './sites';

type Scope = Site & { orgId: string };

export type Listing = { collections: CollectionView[]; pending: number };

export type Made = { ok: true; path: string; text: string } | { ok: false; error: string };

const NOT_IN_COLLECTION = 'This file is not part of a content collection';
const NO_COLLECTION = 'This collection no longer exists';
const EXISTS = 'A file with this name already exists';
const BLOB_BATCH = 8;
const MAX_ENTRY_BYTES = 1_000_000;
const COMMIT_SUBJECT = 'Update content from Studio';

const inRepo = (site: Site, path: string): string => (site.root ? `${site.root}/${path}` : path);

export async function repoFiles(hub: SiteHub, site: Site, drafts: EntryDraft[]): Promise<ProjectFiles> {
  const head = await hub.headOf(site.repo, site.branch);
  const tree = (await hub.treeAt(site.repo, head)).filter((entry) => underRoot(site.root, entry.path) && entry.size <= MAX_FILE_BYTES);
  const blobs = new Map(tree.map((entry) => [withinRoot(site.root, entry.path), entry.sha]));
  const removed = new Set(drafts.filter((draft) => draft.op === DraftOp.Remove).map((draft) => draft.path));
  const texts = new Map(drafts.filter((draft) => draft.op !== DraftOp.Remove).map((draft) => [draft.path, draft.text]));
  const paths = [...new Set([...blobs.keys(), ...texts.keys()])].filter((path) => !removed.has(path));

  return {
    paths,
    read: async (path) => {
      const own = texts.get(path);
      if (own !== undefined) {
        return own;
      }
      const sha = blobs.get(path);
      if (!sha) {
        throw new Error(`missing ${path}`);
      }

      return hub.blobText(site.repo, sha);
    }
  };
}

async function warmed(files: ProjectFiles, collections: Collection[]): Promise<ProjectFiles> {
  const wanted = files.paths.filter((path) => isContentFile(path) && collections.some((one) => path.startsWith(`${one.dir}/`)));
  const cache = new Map<string, string>();
  for (let at = 0; at < wanted.length; at += BLOB_BATCH) {
    await Promise.all(wanted.slice(at, at + BLOB_BATCH).map(async (path) => cache.set(path, await files.read(path))));
  }

  return { paths: files.paths, read: async (path) => cache.get(path) ?? files.read(path) };
}

export async function listing(hub: SiteHub, site: Site, drafts: EntryDraft[]): Promise<Listing> {
  const files = await repoFiles(hub, site, drafts);
  const collections = await detectCollections(files);
  const warm = await warmed(files, collections);

  return { collections: await Promise.all(collections.map(async (one) => ({ ...one, entries: await entriesOf(one, warm.paths, warm.read) }))), pending: drafts.length };
}

export async function ownerOf(hub: SiteHub, site: Site, drafts: EntryDraft[], path: string): Promise<Collection | undefined> {
  if (path.split('/').includes('..') || path.startsWith('/') || !isContentFile(path)) {
    return undefined;
  }

  return (await detectCollections(await repoFiles(hub, site, drafts))).find((one) => path.startsWith(`${one.dir}/`));
}

export async function readEntry(hub: SiteHub, site: Site, drafts: EntryDraft[], path: string): Promise<string | null> {
  if (!(await ownerOf(hub, site, drafts, path))) {
    return null;
  }

  return (await repoFiles(hub, site, drafts)).read(path);
}

export async function saveEntry(db: Parameters<typeof putEntryDraft>[0], hub: SiteHub, scope: Scope, who: EntryDraftWho, drafts: EntryDraft[], path: string, text: string): Promise<string | null> {
  if (text.length > MAX_ENTRY_BYTES) {
    return 'This entry is too large';
  }
  if (!(await ownerOf(hub, scope, drafts, path))) {
    return NOT_IN_COLLECTION;
  }
  const created = drafts.find((draft) => draft.path === path)?.op === DraftOp.Create;
  await putEntryDraft(db, scope, who, { path, op: created ? DraftOp.Create : DraftOp.Write, text });

  return null;
}

export async function createEntry(db: Parameters<typeof putEntryDraft>[0], hub: SiteHub, scope: Scope, who: EntryDraftWho, drafts: EntryDraft[], collection: string, title: string, today: string): Promise<Made> {
  const files = await repoFiles(hub, scope, drafts);
  const found = (await detectCollections(files)).find((one) => one.id === collection);
  if (!found) {
    return { ok: false, error: NO_COLLECTION };
  }
  const made = newEntry(found, title, files.paths, today);
  if (files.paths.includes(made.path)) {
    return { ok: false, error: EXISTS };
  }
  await putEntryDraft(db, scope, who, { path: made.path, op: DraftOp.Create, text: made.text });

  return { ok: true, ...made };
}

export async function removeEntry(db: Parameters<typeof putEntryDraft>[0], hub: SiteHub, scope: Scope, who: EntryDraftWho, drafts: EntryDraft[], path: string): Promise<string | null> {
  if (!(await ownerOf(hub, scope, drafts, path))) {
    return NOT_IN_COLLECTION;
  }
  if (drafts.find((draft) => draft.path === path)?.op === DraftOp.Create) {
    await clearEntryDrafts(db, scope, [path]);

    return null;
  }
  await putEntryDraft(db, scope, who, { path, op: DraftOp.Remove, text: '' });

  return null;
}

export async function publishEntries(db: Parameters<typeof putEntryDraft>[0], hub: SiteHub, scope: Scope, drafts: EntryDraft[]): Promise<string | null> {
  const parent = await hub.headOf(scope.repo, scope.branch);
  const files = Object.fromEntries(drafts.map((draft) => [inRepo(scope, draft.path), draft.op === DraftOp.Remove ? null : draft.text]));
  const sha = await hub.commitFiles({ repo: scope.repo, branch: scope.branch, parent, message: drafts.length === 1 ? `${COMMIT_SUBJECT}: ${drafts[0].path}` : `${COMMIT_SUBJECT} (${drafts.length} files)`, files });
  await clearEntryDrafts(db, scope, drafts.map((draft) => draft.path));

  return sha;
}
