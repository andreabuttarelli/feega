import { mkdir, stat, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, posix, relative, sep } from 'node:path';
import { Kind, kindOf, mentionOf, type Attached } from '../../attachments';

const ATTACHMENTS_DIR = '.feega/attachments';
const IGNORE_FILE = '.gitignore';
const IGNORE_ALL = '*\n';
const BASE64 = 'base64';
const FALLBACK_NAME = 'file';

type Placement = { root: string; chat: string; files: Attached[] };

const safeName = (name: string): string => basename(name.replace(/\\/g, '/')) || FALLBACK_NAME;

function freshName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let candidate = name;
  for (let n = 2; taken.has(candidate); n++) {
    candidate = `${stem}-${n}${extension}`;
  }
  taken.add(candidate);

  return candidate;
}

function insideRoot(root: string, path: string): string | null {
  const inside = relative(root, path);

  return inside === '' || inside.startsWith('..') || isAbsolute(inside) ? null : inside.split(sep).join(posix.sep);
}

async function referenced(root: string, path: string): Promise<string> {
  const isFolder = (await stat(path).catch(() => null))?.isDirectory() ?? false;
  if (isFolder) {
    return mentionOf(Kind.Folder, path);
  }

  return mentionOf(Kind.Reference, insideRoot(root, path) ?? path);
}

export async function placeFiles({ root, chat, files }: Placement): Promise<string[]> {
  const folder = join(root, ATTACHMENTS_DIR, chat);
  const taken = new Set<string>();
  const mentions: string[] = [];

  for (const file of files) {
    if ('path' in file) {
      mentions.push(await referenced(root, file.path));
      continue;
    }

    await mkdir(folder, { recursive: true });
    await writeFile(join(root, ATTACHMENTS_DIR, IGNORE_FILE), IGNORE_ALL);
    const name = freshName(safeName(file.name), taken);
    await writeFile(join(folder, name), Buffer.from(file.data, BASE64));
    mentions.push(mentionOf(kindOf(name, ''), posix.join(ATTACHMENTS_DIR, chat, name)));
  }

  return mentions;
}
