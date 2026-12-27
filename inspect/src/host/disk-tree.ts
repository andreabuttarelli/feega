import { access, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { entryOf } from './static-dev';
import { BOARDS_DIR } from '../../../packages/boards/src/model';
import { chosenApp, isWebProject, type Tree } from './app-root';
import { isCrowded } from './crowded';
import type { Folder } from './diagnosis';

export const diskTree: Tree = {
  has: (path) => access(path).then(() => true, () => false),
  dirs: async (path) => (isCrowded(path) ? [] : readdir(path, { withFileTypes: true }).then((all) => all.filter((e) => e.isDirectory()).map((e) => e.name), () => [])),
  html: (dir) => entryOf(dir).then((entry) => entry !== null),
  runs: (dir) => readFile(join(dir, 'package.json'), 'utf8').then(isWebProject, () => false)
};

export async function projectRootAt(dir: string, workspace = dir): Promise<string> {
  const app = await chosenApp(dir, workspace, diskTree);

  return app === null || (app !== workspace && (await diskTree.has(join(workspace, BOARDS_DIR)))) ? workspace : app;
}

export const diskFolder = (dir: string): Folder => ({
  read: (name) => readFile(join(dir, name), 'utf8').catch(() => null),
  names: () => readdir(dir).catch(() => [])
});
