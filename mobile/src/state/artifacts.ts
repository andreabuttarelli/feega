export enum ArtifactKind {
  Picture = 'picture',
  Svg = 'svg',
  Note = 'note',
  Page = 'page',
  Other = 'other'
}

export type Artifact = { path: string; kind: ArtifactKind };

const MAX_ARTIFACTS = 12;
const CLOSE_DISTANCE = 120;
const CLOSE_FAST_DISTANCE = 30;
const CLOSE_VELOCITY = 1;

const KIND_OF_EXTENSION: Record<string, ArtifactKind> = {
  png: ArtifactKind.Picture,
  jpg: ArtifactKind.Picture,
  jpeg: ArtifactKind.Picture,
  gif: ArtifactKind.Picture,
  webp: ArtifactKind.Picture,
  svg: ArtifactKind.Svg,
  md: ArtifactKind.Note,
  html: ArtifactKind.Page,
  htm: ArtifactKind.Page
};

const PATH = /(?<![\w./@:-])\/?(?:[\w@.-]+\/)*[\w@-][\w@.-]*\.(?:png|jpe?g|gif|webp|svg|md|html?)(?![\w-]|\.\w)/gi;

export const kindOfPath = (path: string): ArtifactKind => KIND_OF_EXTENSION[path.split('.').at(-1)?.toLowerCase() ?? ''] ?? ArtifactKind.Other;

export function artifactsOf(text: string): Artifact[] {
  const paths = [...new Set(text.match(PATH) ?? [])];

  return paths.slice(0, MAX_ARTIFACTS).map((path) => ({ path, kind: kindOfPath(path) }));
}

export function withoutRoot(path: string, root: string): string {
  const prefix = root.endsWith('/') ? root : `${root}/`;

  return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

export const nextIndex = (at: number, count: number, step: 1 | -1): number => Math.min(count - 1, Math.max(0, at + step));

export const pictureAt = (offset: number, width: number, count: number): number => Math.min(count - 1, Math.max(0, Math.round(offset / width)));

export const shouldClose = (distance: number, velocity: number): boolean => distance > CLOSE_DISTANCE || (distance > CLOSE_FAST_DISTANCE && velocity > CLOSE_VELOCITY);

const IS_PICTURE = new Set([ArtifactKind.Picture, ArtifactKind.Svg]);

export function picturesOfChat(texts: string[]): Artifact[] {
  const all = texts.flatMap((text) => artifactsOf(text)).filter((one) => IS_PICTURE.has(one.kind));
  const seen = new Set<string>();

  return all.filter((one) => !seen.has(one.path) && !!seen.add(one.path));
}

const PREVIEW_LINES = 6;
const MARKS = /^(#{1,6}\s+|[-*]\s+|>\s?)|[*`_]/g;

export type Preview = { title: string | null; lines: string[] };

export function previewOf(note: string): Preview {
  const rows = note.split('\n').map((row) => row.trim()).filter((row) => row !== '');
  const heading = rows[0]?.startsWith('#') ? rows[0].replace(MARKS, '').trim() : null;
  const body = (heading === null ? rows : rows.slice(1)).map((row) => row.replace(MARKS, '').trim());

  return { title: heading, lines: body.slice(0, PREVIEW_LINES) };
}
