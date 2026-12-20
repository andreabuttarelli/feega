import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';

const PARENT = '..';

const inside = (root: string, path: string): boolean => {
  const from = relative(root, path);

  return from !== '' && from !== PARENT && !from.startsWith(`${PARENT}${sep}`) && !isAbsolute(from);
};

export async function projectFile(root: string, path: string): Promise<string | null> {
  if (path.split(/[\\/]/).includes(PARENT)) {
    return null;
  }

  try {
    const at = isAbsolute(path) ? path : join(root, path);
    const [realRoot, realAt] = await Promise.all([realpath(root), realpath(at)]);
    if (!inside(realRoot, realAt) || !(await stat(realAt)).isFile()) {
      return null;
    }
    const lexical = relative(root, at);

    return inside(root, at) ? lexical : relative(realRoot, realAt);
  } catch {
    return null;
  }
}

export async function projectFiles(root: string, paths: string[]): Promise<Record<string, string | null>> {
  const found = await Promise.all(paths.map((path) => projectFile(root, path)));

  return Object.fromEntries(paths.map((path, at) => [path, found[at]]));
}
