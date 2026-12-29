import { EntryKind, type Snapshot, type TreeEntry } from '$lib/server/mcp/ports';
import { Access, guardedPath } from '../../../../packages/share-protocol/src/file-path';
import { BOARDS_DIR } from '../../../../packages/boards/src/model';
import { LIMITS } from './limits';

const HIDDEN = '.';

export function readablePath(path: string): boolean {
  const guarded = guardedPath(path, Access.Read);
  if (!guarded.ok || guarded.path !== path) {
    return false;
  }

  const open = path.startsWith(`${BOARDS_DIR}/`) ? path.slice(BOARDS_DIR.length + 1) : path;
  const segments = open.split('/');

  return segments.length <= LIMITS.pathDepth && segments.every((segment) => !segment.startsWith(HIDDEN));
}

export type RepoFiles = ReturnType<typeof repoFiles>;

export function repoFiles(snapshot: Snapshot) {
  const folders = new Map<string, Promise<TreeEntry[]>>();

  const listing = (sha: string): Promise<TreeEntry[]> => {
    const known = folders.get(sha) ?? snapshot.tree(sha);
    folders.set(sha, known);

    return known;
  };

  async function walk(path: string): Promise<TreeEntry | null> {
    let found: TreeEntry | null = { path: '', sha: snapshot.root, size: 0, kind: EntryKind.Folder };
    for (const segment of path.split('/')) {
      if (found?.kind !== EntryKind.Folder) {
        return null;
      }
      found = (await listing(found.sha)).find((entry) => entry.path === segment) ?? null;
    }

    return found;
  }

  async function file(path: string): Promise<TreeEntry | null> {
    const found = readablePath(path) ? await walk(path) : null;

    return found?.kind === EntryKind.File ? found : null;
  }

  return { file, folder: walk, tree: snapshot.tree, blob: snapshot.blob };
}
