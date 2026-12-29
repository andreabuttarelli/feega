import { createHash } from 'node:crypto';
import type { BaseEntry } from '$lib/server/cloud-sandbox/collect';
import { threeWay } from '$lib/server/cloud-sandbox/start-point';
import type { Clash } from '$lib/server/cloud-sandbox/clash';
import { EntryKind, TreeDepth, type Snapshot, type TreeEntry } from '$lib/server/mcp/ports';
import { applyEdits, diffSheets, type Sheet } from '$lib/web-boards/edits';
import { BOARDS_DIR, LAYOUT_FILE, isSafeId, parseLayout, serializeLayout } from '../../../../packages/boards/src/model';

export type Files = Map<string, BaseEntry>;

export type Bytes = { read: (sha: string) => Promise<Buffer>; keep: (bytes: Buffer) => string; kept: (sha: string) => Buffer | undefined; sizeOf: (sha: string) => number; seen: (entries: BaseEntry[]) => Files };

export type Three = { base: Files; ours: Files; theirs: Files };

const FILE_MODE = '100644';
const SYMLINK_MODE = '120000';
const FOLDER_PREFIX = 'dir:';
const ROOT = `${FOLDER_PREFIX}`;

export const shaOf = (bytes: Buffer): string => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

export const boardDir = (board: string): string => `${BOARDS_DIR}/${board}/`;

const layoutPath = (board: string): string => `${boardDir(board)}${LAYOUT_FILE}`;

export const hasBoard = (files: Files, board: string): boolean => files.has(layoutPath(board));

export function bytesOver(readRemote: (sha: string) => Promise<Buffer>): Bytes {
  const local = new Map<string, Buffer>();
  const sizes = new Map<string, number>();

  return {
    kept: (sha) => local.get(sha),
    sizeOf: (sha) => local.get(sha)?.length ?? sizes.get(sha) ?? 0,
    seen: (entries) => {
      for (const { sha, size = 0 } of entries) {
        sizes.set(sha, size);
      }

      return new Map(entries.map((entry) => [entry.path, entry]));
    },
    read: async (sha) => local.get(sha) ?? readRemote(sha),
    keep: (bytes) => {
      const sha = shaOf(bytes);
      local.set(sha, bytes);

      return sha;
    }
  };
}

export async function sheetOf(files: Files, bytes: Bytes, board: string): Promise<Sheet | null> {
  const layout = files.get(layoutPath(board));
  if (!layout || layout.mode === SYMLINK_MODE) {
    return null;
  }

  const { title, items } = parseLayout((await bytes.read(layout.sha)).toString('utf8'), board);
  const versions = Object.fromEntries(items.flatMap((item) => {
    const file = files.get(`${boardDir(board)}${item.source}`);

    return file && file.mode !== SYMLINK_MODE ? [[item.id, file.sha]] : [];
  }));

  return { title, items, versions };
}

export function withSheet(files: Files, bytes: Bytes, board: string, was: Sheet | null, now: Sheet): Files {
  const next = new Map(files);
  const dir = boardDir(board);
  for (const item of (was?.items ?? []).filter((one) => was?.versions[one.id])) {
    next.delete(`${dir}${item.source}`);
  }

  for (const item of now.items) {
    const sha = now.versions[item.id];
    const path = `${dir}${item.source}`;
    if (sha) {
      next.set(path, { path, sha, mode: files.get(path)?.mode ?? FILE_MODE, size: bytes.sizeOf(sha) });
    }
  }
  const layout = Buffer.from(serializeLayout(now));

  return next.set(layoutPath(board), { path: layoutPath(board), sha: bytes.keep(layout), mode: FILE_MODE, size: layout.length });
}

const boardOf = (path: string): string | null => {
  const [id, ...rest] = path.startsWith(`${BOARDS_DIR}/`) ? path.slice(BOARDS_DIR.length + 1).split('/') : [''];

  return rest.length > 0 && isSafeId(id) ? id : null;
};

const boardsChanged = (from: Files, to: Files): Set<string> => new Set([...from.keys(), ...to.keys()].filter((path) => from.get(path)?.sha !== to.get(path)?.sha).flatMap((path) => boardOf(path) ?? []));

const only = (files: Files, keep: (path: string) => boolean): BaseEntry[] => [...files.values()].filter((entry) => keep(entry.path));

export async function merged({ base, ours, theirs }: Three, bytes: Bytes): Promise<{ files: Files; clashes: Clash[] }> {
  const mine = boardsChanged(base, ours);
  const both = [...boardsChanged(base, theirs)].filter((id) => mine.has(id) && hasBoard(ours, id) && hasBoard(theirs, id));
  const apart = (path: string) => !both.includes(boardOf(path) ?? '');
  const { entries, clashes } = threeWay(only(base, apart), only(ours, apart), only(theirs, apart));

  let files: Files = new Map(theirs);
  for (const entry of entries) {
    entry.sha === null ? files.delete(entry.path) : files.set(entry.path, { path: entry.path, sha: entry.sha, mode: entry.mode, size: bytes.sizeOf(entry.sha) });
  }
  for (const id of both) {
    const [was, now, other] = [await sheetOf(base, bytes, id), await sheetOf(ours, bytes, id), await sheetOf(theirs, bytes, id)];
    const start: Sheet = was ?? { title: other!.title, items: [], versions: {} };
    files = withSheet(files, bytes, id, other, applyEdits(other!, diffSheets(start, now!)).sheet);
  }

  return { files, clashes };
}

const kindOf = (mode: string): EntryKind => (mode === SYMLINK_MODE ? EntryKind.Other : EntryKind.File);

function childrenOf(files: Files, folder: string): TreeEntry[] {
  const found = new Map<string, TreeEntry>();
  for (const { path, sha, mode, size } of files.values()) {
    if (!path.startsWith(folder)) {
      continue;
    }
    const [name, ...rest] = path.slice(folder.length).split('/');
    found.set(name, rest.length > 0 ? { path: name, sha: `${FOLDER_PREFIX}${folder}${name}/`, size: 0, kind: EntryKind.Folder } : { path: name, sha, size: size ?? 0, kind: kindOf(mode) });
  }

  return [...found.values()];
}

export function snapshotOver(files: Files, bytes: Bytes): Snapshot {
  return {
    root: ROOT,
    blob: bytes.read,
    tree: async (sha, depth = TreeDepth.Folder) => {
      const folder = sha.slice(FOLDER_PREFIX.length);

      return depth === TreeDepth.Folder ? childrenOf(files, folder) : only(files, (path) => path.startsWith(folder)).map((entry) => ({ path: entry.path.slice(folder.length), sha: entry.sha, size: entry.size ?? 0, kind: kindOf(entry.mode) }));
    }
  };
}
