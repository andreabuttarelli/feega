import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, posix, relative, sep } from 'node:path';
import { Kind, kindOf, mentionOf, type Attached } from '../../attachments';
import { chatAttachmentsDir } from '../chat-folder';
import { feegaHome } from '../feega-home';

const BASE64 = 'base64';
const FALLBACK_NAME = 'file';
const SAFE_CHAT = /^[A-Za-z0-9_-]+$/;

type Placement = { root: string; chat: string; files: Attached[]; home?: string };

const safeName = (name: string): string => basename(name.replace(/\\/g, '/')) || FALLBACK_NAME;

const safeChat = (chat: string): string | null => (SAFE_CHAT.test(chat) ? chat : null);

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

export async function placeFiles({ root, chat, files, home = feegaHome() }: Placement): Promise<string[]> {
  const folder = chatAttachmentsDir(root, chat, home);
  const taken = new Set<string>();
  const mentions: string[] = [];

  for (const file of files) {
    if ('path' in file) {
      mentions.push(await referenced(root, file.path));
      continue;
    }

    await mkdir(folder, { recursive: true });
    const name = freshName(safeName(file.name), taken);
    const path = join(folder, name);
    await writeFile(path, Buffer.from(file.data, BASE64));
    mentions.push(mentionOf(kindOf(name, ''), path));
  }

  return mentions;
}

export async function removeAttachments(root: string, chat: string, home = feegaHome()): Promise<void> {
  const name = safeChat(chat);
  if (name === null) {
    return;
  }

  await rm(chatAttachmentsDir(root, name, home), { recursive: true, force: true });
}
