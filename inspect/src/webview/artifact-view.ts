import { FileKind } from '../file-kind';
import { pictureSize, type Size } from '../picture-size';
import type { ArtifactBytes } from './file-refs.svelte';

export enum Inline {
  Thumb = 'thumb',
  Player = 'player',
  Frame = 'frame',
  Reader = 'reader'
}

export enum Full {
  Lightbox = 'lightbox',
  Frame = 'frame',
  Reader = 'reader',
  Nothing = 'nothing'
}

export type ArtifactView = { inline: Inline; full: Full };

export const ARTIFACT_VIEWS: Partial<Record<FileKind, ArtifactView>> = {
  [FileKind.Image]: { inline: Inline.Thumb, full: Full.Lightbox },
  [FileKind.Video]: { inline: Inline.Player, full: Full.Nothing },
  [FileKind.Html]: { inline: Inline.Frame, full: Full.Frame },
  [FileKind.Markdown]: { inline: Inline.Reader, full: Full.Reader }
};

export type ArtifactCard = { key: string; kind: FileKind; name: string; path: string | null; bytes: ArtifactBytes | null | undefined };

export type ViewerCard = { key: string; name: string; path: string | null; bytes: ArtifactBytes; full: Full };

export const FRAME_WIDTH_PX = 1280;
export const FRAME_ASPECT = '16 / 10';
const PREVIEW_LINES = 6;
const EXCERPT_LINES = 16;
const HEADING = /^#{1,6}\s+(.*)$/;
const BASE64_DATA = 'data:';
const HEADER_BASE64_CHARS = 87_384;
export const SOLO_MAX_HEIGHT_PX = 200;
export const SOLO_MAX_WIDTH_PX = 240;

export const nameOf = (path: string): string => path.split('/').at(-1) ?? path;

export const dataUrl = ({ mimeType, data }: ArtifactBytes): string => `${BASE64_DATA}${mimeType};base64,${data}`;

export function textOf({ data }: ArtifactBytes): string {
  const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));

  return new TextDecoder().decode(bytes);
}

export const sizeOfPicture = ({ data }: ArtifactBytes): Size | null => pictureSize(Uint8Array.from(atob(data.slice(0, HEADER_BASE64_CHARS)), (char) => char.charCodeAt(0)));

export const soloWidth = ({ w, h }: Size): number => Math.min(w, SOLO_MAX_WIDTH_PX, Math.round((SOLO_MAX_HEIGHT_PX * w) / h));

export function titleOf(text: string, fallback: string): string {
  const heading = text.split('\n').map((line) => line.match(HEADING)?.[1]).find(Boolean);

  return heading ?? fallback;
}

export function previewOf(text: string): string {
  const lines = text.split('\n');
  const body = lines.filter((line, at) => line.trim() && !(at === lines.findIndex((each) => HEADING.test(each)) && HEADING.test(line)));

  return body.slice(0, PREVIEW_LINES).join('\n');
}

export function excerptOf(text: string): string {
  const lines = text.split('\n');
  const title = lines.findIndex((line) => HEADING.test(line));

  return lines.filter((_, at) => at !== title).slice(0, EXCERPT_LINES).join('\n').trim();
}

export const hasView = (kind: FileKind): boolean => kind in ARTIFACT_VIEWS;

export const lightboxOf = (cards: ArtifactCard[]): ArtifactCard[] => cards.filter((card) => ARTIFACT_VIEWS[card.kind]?.full === Full.Lightbox && card.bytes);

export const stepped = (at: number, by: number, count: number): number => (at + by + count) % count;
