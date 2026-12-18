import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { KEY_SEPARATOR, Scope, USER_REF_PREFIX, type Found } from '../../agents/agent-import/found';
import { DETECTORS, type Detector } from '../../agents/agent-import/registry';

export type ScanRoots = { root: string; home: string };

const MAX_BYTES = 200_000;
const MAX_PER_DIR = 60;
const ROOT = '.';

const namesIn = (dir: string): Promise<string[]> => readdir(dir).then((names) => names.sort(), () => []);

const textOf = async (file: string): Promise<string | null> => {
  try {
    return (await stat(file)).size <= MAX_BYTES ? await readFile(file, 'utf8') : null;
  } catch {
    return null;
  }
};

const refOf = (row: Detector, name: string): string => {
  const path = row.base === ROOT ? name : `${row.base}/${name}`;

  return row.scope === Scope.User ? `${USER_REF_PREFIX}${path}` : path;
};

async function scanRow(row: Detector, roots: ScanRoots): Promise<Found[]> {
  const dir = join(row.scope === Scope.User ? roots.home : roots.root, row.base);
  const names = (await namesIn(dir)).filter((name) => row.pattern.test(name)).slice(0, MAX_PER_DIR);
  const found = await Promise.all(
    names.map(async (name) => {
      const text = await textOf(join(dir, name));
      if (text === null) {
        return [];
      }
      const stem = row.pattern.exec(name)![1];
      const ref = refOf(row, name);

      return row.parse(stem, text).map((draft): Found => ({ ...draft, ref: draft.key ? `${ref}${KEY_SEPARATOR}${draft.key}` : ref, app: row.app, scope: row.scope }));
    })
  );

  return found.flat();
}

export async function scanAgents(roots: ScanRoots): Promise<Found[]> {
  const rows = await Promise.all(DETECTORS.map((row) => scanRow(row, roots)));
  const seen = new Set<string>();

  return rows.flat().filter((found) => !seen.has(found.ref) && seen.add(found.ref));
}
