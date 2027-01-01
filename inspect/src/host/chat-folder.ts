import { createHash } from 'node:crypto';
import { mkdir, realpath, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { feegaHome } from './feega-home';

const FEEGA_DIR = '.feega';
const ATTACHMENTS_DIR = 'attachments';
const ARTIFACTS_DIR = 'artifacts';
const IGNORE_ALL = '*\n';
const PROJECT_KEY_CHARS = 16;

export const projectKey = (root: string): string => createHash('sha256').update(root).digest('hex').slice(0, PROJECT_KEY_CHARS);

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

export async function chatAttachmentFile(root: string, chat: string, path: string, home = feegaHome()): Promise<string | null> {
  return verifiedFile(chatAttachmentsDir(root, chat, home), path);
}

export async function ensureLocalArtifacts(root: string): Promise<string> {
  const dir = join(root, FEEGA_DIR, ARTIFACTS_DIR);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, '.gitignore'), IGNORE_ALL);

  return dir;
}
