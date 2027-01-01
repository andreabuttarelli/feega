import { mkdir, realpath, stat, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, sep } from 'node:path';
import { feegaHome } from './feega-home';
import { stateDirFor } from './state-dir';

const FEEGA_DIR = '.feega';
const ATTACHMENTS_DIR = 'attachments';
const ARTIFACTS_DIR = 'artifacts';
const IGNORE_ALL = '*\n';

const projectKey = (root: string): string => basename(stateDirFor(root));

const projectFolder = (kind: string, root: string, home = feegaHome()): string => join(home, FEEGA_DIR, kind, projectKey(root));

export const attachmentsDir = (root: string, home = feegaHome()): string => projectFolder(ATTACHMENTS_DIR, root, home);

export const chatAttachmentsDir = (root: string, chat: string, home = feegaHome()): string => join(attachmentsDir(root, home), chat);

export const artifactsDir = (root: string, home = feegaHome()): string => projectFolder(ARTIFACTS_DIR, root, home);

export async function verifiedFile(folder: string, path: string): Promise<string | null> {
  if (!isAbsolute(path)) {
    return null;
  }

  try {
    const [base, target] = await Promise.all([realpath(folder), realpath(path)]);
    const way = relative(base, target);
    if (way === '' || way === '..' || way.startsWith(`..${sep}`) || isAbsolute(way)) {
      return null;
    }

    return (await stat(target)).isFile() ? path : null;
  } catch {
    return null;
  }
}

export async function ensureLocalArtifacts(root: string): Promise<string> {
  const dir = join(root, FEEGA_DIR, ARTIFACTS_DIR);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, '.gitignore'), IGNORE_ALL);

  return dir;
}
