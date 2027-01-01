import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { Access, protectedPath } from '../../../../packages/share-protocol/src/file-path';
import { FileKind, MIME_OF_EXTENSION, extensionOf, fileKindOf } from '../../file-kind';
import { IMAGE_SIGNATURES, headOf } from '../artifact-files';
import { projectFile } from '../file-refs';
import { chatAttachmentFile, chatAttachmentsDir } from '../chat-folder';

export const PHONE_MESSAGE_BYTES = 1024 * 1024;

const KIBIBYTE = 1024;
const MEGABYTE = KIBIBYTE * KIBIBYTE;
const PARENT = '..';
const NOT_FOUND = 'ENOENT';
const PICTURE_BYTES = 600 * KIBIBYTE;
const PICTURE_READ_LIMIT = 25 * MEGABYTE;
const TEXT_LIMIT = 256 * KIBIBYTE;
const FIRST_LINE = 1;

export enum FileShape {
  Picture = 'picture',
  Svg = 'svg',
  Note = 'note',
  Page = 'page',
  Text = 'text'
}

export type PhoneFileAsk = { root: string; chat?: string; path: string; line: number; rid: string };

export type Shrunk = { mime: string; data: Buffer };

export type Shrink = (file: string, budget: number) => Promise<Shrunk | null>;

export type PhoneFileReply =
  | { rid: string; ok: true; path: string; shape: FileShape; mime: string; data?: string; text?: string; line: number }
  | { rid: string; ok: false; path: string; reason: string; private?: true };

const REASONS = {
  outside: 'That file is not in the project.',
  private: 'That file is private. Feega does not show keys or settings files.',
  tooBig: 'That file is too big to show on the phone.',
  notShown: 'The phone cannot show that kind of file.',
  gone: 'That file is not there any more.',
  broken: 'That picture could not be read.',
  longReply: 'That file is too big to send to the phone.'
} as const;

const TEXT_SHAPE: Partial<Record<FileKind, FileShape>> = { [FileKind.Markdown]: FileShape.Note, [FileKind.Html]: FileShape.Page };

const refused = (ask: PhoneFileAsk, path: string, reason: string): PhoneFileReply => ({ rid: ask.rid, ok: false, path, reason, ...(reason === REASONS.private ? { private: true as const } : {}) });

const fits = (reply: PhoneFileReply): boolean => JSON.stringify(reply).length < PHONE_MESSAGE_BYTES;

const isPrivate = (root: string, real: string): boolean => protectedPath(relative(root, real), Access.Read);

const isOutside = (way: string): boolean => way === PARENT || way.startsWith(`${PARENT}${sep}`) || isAbsolute(way);

async function wasInProject(root: string, path: string): Promise<boolean> {
  const at = isAbsolute(path) ? path : join(root, path);
  const way = relative(root, at);
  if (isOutside(way) || path.split(/[\\/]/).includes(PARENT)) {
    return false;
  }

  return stat(at).then(
    () => false,
    (error: NodeJS.ErrnoException) => error.code === NOT_FOUND
  );
}

async function missingReply(ask: PhoneFileAsk): Promise<PhoneFileReply> {
  if (!(await wasInProject(ask.root, ask.path))) {
    return refused(ask, ask.path, REASONS.outside);
  }

  const isHidden = protectedPath(relative(ask.root, join(ask.root, ask.path)), Access.Read);

  return refused(ask, ask.path, isHidden ? REASONS.private : REASONS.gone);
}

async function pictureOf(file: string, size: number, shrink: Shrink): Promise<Shrunk | null> {
  if (size <= PICTURE_BYTES) {
    return { mime: MIME_OF_EXTENSION[extensionOf(file)], data: await readFile(file) };
  }

  const smaller = await shrink(file, PICTURE_BYTES);

  return smaller && smaller.data.length <= PICTURE_BYTES ? smaller : null;
}

async function pictureReply(ask: PhoneFileAsk, path: string, file: string, size: number, shrink: Shrink): Promise<PhoneFileReply> {
  const picture = await pictureOf(file, size, shrink);
  if (picture === null) {
    return refused(ask, path, REASONS.tooBig);
  }

  return { rid: ask.rid, ok: true, path, shape: FileShape.Picture, mime: picture.mime, data: picture.data.toString('base64'), line: FIRST_LINE };
}

async function textReply(ask: PhoneFileAsk, path: string, file: string, shape: FileShape): Promise<PhoneFileReply> {
  const text = (await readFile(file)).toString('utf8');

  return { rid: ask.rid, ok: true, path, shape, mime: MIME_OF_EXTENSION[extensionOf(file)] ?? 'text/plain', text, line: Math.max(FIRST_LINE, Math.floor(ask.line)) };
}

async function shown(ask: PhoneFileAsk, path: string, file: string, shrink: Shrink): Promise<PhoneFileReply> {
  const extension = extensionOf(file);
  const kind = fileKindOf(file);
  const { size } = await stat(file);
  const head = await headOf(file);

  if (kind === FileKind.Image) {
    const sniff = IMAGE_SIGNATURES[extension];
    if (!sniff?.(head)) {
      return refused(ask, path, REASONS.broken);
    }
    if (extension === 'svg') {
      return size > TEXT_LIMIT ? refused(ask, path, REASONS.tooBig) : textReply(ask, path, file, FileShape.Svg);
    }

    return size > PICTURE_READ_LIMIT ? refused(ask, path, REASONS.tooBig) : pictureReply(ask, path, file, size, shrink);
  }

  if (kind === FileKind.Video || kind === FileKind.Pdf || head.includes(0)) {
    return refused(ask, path, REASONS.notShown);
  }

  return size > TEXT_LIMIT ? refused(ask, path, REASONS.tooBig) : textReply(ask, path, file, TEXT_SHAPE[kind] ?? FileShape.Text);
}

type Allowed = { path: string; file: string; hidden: boolean };

async function allowedFile(root: string, path: string, chat?: string): Promise<Allowed | null> {
  const inside = await projectFile(root, path);
  if (inside !== null) {
    try {
      const [realRoot, real] = await Promise.all([realpath(root), realpath(join(root, inside))]);

      return { path: inside, file: real, hidden: isPrivate(root, join(root, inside)) || isPrivate(realRoot, real) };
    } catch {
      return null;
    }
  }
  if (!chat) {
    return null;
  }

  const outside = await chatAttachmentFile(root, chat, path);
  if (outside === null) {
    return null;
  }

  try {
    const [folder, real] = await Promise.all([realpath(chatAttachmentsDir(root, chat)), realpath(outside)]);

    return { path: outside, file: real, hidden: protectedPath(relative(folder, real), Access.Read) };
  } catch {
    return null;
  }
}

export async function showable(root: string, path: string, chat?: string): Promise<string | null> {
  const allowed = await allowedFile(root, path, chat);

  return allowed === null || allowed.hidden ? null : allowed.path;
}

export async function phoneFile(ask: PhoneFileAsk, shrink: Shrink): Promise<PhoneFileReply> {
  const allowed = await allowedFile(ask.root, ask.path, ask.chat);
  if (allowed === null) {
    return missingReply(ask);
  }
  if (allowed.hidden) {
    return refused(ask, allowed.path, REASONS.private);
  }

  try {
    const reply = await shown(ask, allowed.path, allowed.file, shrink);

    return fits(reply) ? reply : refused(ask, allowed.path, REASONS.longReply);
  } catch {
    return refused(ask, allowed.path, REASONS.gone);
  }
}
