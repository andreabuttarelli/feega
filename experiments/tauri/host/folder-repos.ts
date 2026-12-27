import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { repoOfConfig } from '../../../desktop/src/main/local-repo';

export const repoOfFolder = (dir: string): Promise<string | null> => readFile(join(dir, '.git', 'config'), 'utf8').then(repoOfConfig, () => null);

export function folderRepos(learned: () => void) {
  const known = new Map<string, string | null>();
  const asked = new Set<string>();
  let reading = false;

  const readAll = async () => {
    reading = true;
    let changed = false;
    for (const dir of asked) {
      asked.delete(dir);
      const repo = await repoOfFolder(dir);
      changed ||= known.get(dir) !== repo;
      known.set(dir, repo);
    }
    reading = false;
    changed && learned();
  };

  return (dir: string): string | null => {
    asked.add(dir);
    reading || void readAll();

    return known.get(dir) ?? null;
  };
}
