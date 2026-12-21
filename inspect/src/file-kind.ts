export enum FileKind {
  Image = 'image',
  Video = 'video',
  Html = 'html',
  Markdown = 'markdown',
  Pdf = 'pdf',
  Other = 'other'
}

export const MIME_OF_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  html: 'text/html',
  htm: 'text/html',
  md: 'text/markdown',
  pdf: 'application/pdf'
};

const EXTENSIONS_OF_KIND: Record<FileKind, string[]> = {
  [FileKind.Image]: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'],
  [FileKind.Video]: ['mp4', 'webm', 'mov'],
  [FileKind.Html]: ['html', 'htm'],
  [FileKind.Markdown]: ['md'],
  [FileKind.Pdf]: ['pdf'],
  [FileKind.Other]: []
};

const KIND_OF_EXTENSION = new Map<string, FileKind>(Object.entries(EXTENSIONS_OF_KIND).flatMap(([kind, extensions]) => extensions.map((extension) => [extension, kind as FileKind] as const)));

export const REFERENCED_EXTENSIONS = Object.values(EXTENSIONS_OF_KIND).flat();

export const extensionOf = (path: string): string => path.split('.').at(-1)?.toLowerCase() ?? '';

export const fileKindOf = (path: string): FileKind => KIND_OF_EXTENSION.get(extensionOf(path)) ?? FileKind.Other;
