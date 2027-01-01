import { open, readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { FileKind, MIME_OF_EXTENSION, extensionOf, fileKindOf } from '../file-kind';
import { projectFile } from './file-refs';
import { artifactsDir, attachmentsDir, verifiedFile } from './chat-folder';
import { previewDirOf } from './preview-store';
import { feegaHome } from './feega-home';

const MEGABYTE = 1024 * 1024;
const BASE64 = 'base64';
const PARENT = '..';
const MAGIC_BYTES = 16;
const SVG_WINDOW = 1024;

export type Artifact = { mimeType: string; data: string };

export type FileOptions = { home?: string; extraRoots?: string[] };

export const ARTIFACT_LIMITS: Partial<Record<FileKind, number>> = {
  [FileKind.Image]: 8 * MEGABYTE,
  [FileKind.Video]: 24 * MEGABYTE,
  [FileKind.Html]: 2 * MEGABYTE,
  [FileKind.Markdown]: 2 * MEGABYTE
};

const startsWith = (head: Buffer, bytes: number[], at = 0): boolean => bytes.every((byte, i) => head[at + i] === byte);

const isText = (head: Buffer): boolean => !head.includes(0);

export const IMAGE_SIGNATURES: Record<string, (head: Buffer) => boolean> = {
  png: (head) => startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: (head) => startsWith(head, [0xff, 0xd8, 0xff]),
  jpeg: (head) => startsWith(head, [0xff, 0xd8, 0xff]),
  gif: (head) => startsWith(head, [0x47, 0x49, 0x46, 0x38]),
  webp: (head) => startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8),
  svg: (head) => isText(head) && /<svg[\s>]/i.test(head.toString('utf8'))
};

const VIDEO_SIGNATURES: Record<string, (head: Buffer) => boolean> = {
  mp4: (head) => startsWith(head, [0x66, 0x74, 0x79, 0x70], 4),
  mov: (head) => startsWith(head, [0x66, 0x74, 0x79, 0x70], 4) || startsWith(head, [0x6d, 0x6f, 0x6f, 0x76], 4) || startsWith(head, [0x6d, 0x64, 0x61, 0x74], 4),
  webm: (head) => startsWith(head, [0x1a, 0x45, 0xdf, 0xa3])
};

const SIGNATURES: Partial<Record<FileKind, (extension: string, head: Buffer) => boolean>> = {
  [FileKind.Image]: (extension, head) => IMAGE_SIGNATURES[extension]?.(head) ?? false,
  [FileKind.Video]: (extension, head) => VIDEO_SIGNATURES[extension]?.(head) ?? false,
  [FileKind.Html]: (_, head) => isText(head),
  [FileKind.Markdown]: (_, head) => isText(head)
};

const hasParent = (path: string): boolean => path.split(/[\\/]/).includes(PARENT);

export async function headOf(path: string): Promise<Buffer> {
  const handle = await open(path, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(Math.max(MAGIC_BYTES, SVG_WINDOW)), 0, SVG_WINDOW, 0);

    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function referencedFile(root: string, path: string, { home = feegaHome(), extraRoots = [] }: FileOptions = {}): Promise<string | null> {
  if (hasParent(path)) {
    return null;
  }
  const inProject = await projectFile(root, path);
  if (inProject !== null || !isAbsolute(path)) {
    return inProject;
  }

  const folders = [attachmentsDir(root, home), artifactsDir(root, home), previewDirOf(home, root), ...extraRoots];
  for (const folder of folders) {
    const found = await verifiedFile(folder, path);
    if (found !== null) {
      return found;
    }
  }

  return null;
}

export async function artifactFile(root: string, path: string, options: FileOptions = {}): Promise<Artifact | null> {
  const kind = fileKindOf(path);
  const limit = ARTIFACT_LIMITS[kind];
  const sniff = SIGNATURES[kind];
  const allowed = limit && sniff ? await referencedFile(root, path, options) : null;
  if (!limit || !sniff || allowed === null) {
    return null;
  }

  try {
    const real = await realpath(isAbsolute(allowed) ? allowed : join(root, allowed));
    const info = await stat(real);
    const extension = extensionOf(real);
    if (!info.isFile() || info.size > limit || fileKindOf(real) !== kind || !sniff(extension, await headOf(real))) {
      return null;
    }
    return { mimeType: MIME_OF_EXTENSION[extension], data: (await readFile(real)).toString(BASE64) };
  } catch {
    return null;
  }
}
