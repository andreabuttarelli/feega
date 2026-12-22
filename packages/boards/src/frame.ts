import { FrameFlavor, sourceOf } from './frame-flavor';

export type FrameSize = { w: number; h: number };

export type FramePreset = FrameSize & { id: string; label: string };

export const FRAME_PRESETS: FramePreset[] = [
  { id: 'link', label: 'Link preview', w: 1200, h: 630 },
  { id: 'post', label: 'Post', w: 1080, h: 1350 },
  { id: 'story', label: 'Story', w: 1080, h: 1920 }
];

export const DEFAULT_FRAME: FrameSize = { w: 1080, h: 1350 };

export const MAX_FRAME_EDGE = 8000;

const SIZE = /(width:\s*)(\d+)(px)?(\s*[,;]\s*height:\s*)(\d+)(px)?/;

const edgeOf = (text: string): number | null => {
  const edge = Math.round(Number(text.trim()));

  return text.trim() !== '' && edge >= 1 && edge <= MAX_FRAME_EDGE ? edge : null;
};

export const customSize = (w: string, h: string): FrameSize | null => {
  const width = edgeOf(w);
  const height = edgeOf(h);

  return width === null || height === null ? null : { w: width, h: height };
};

export const withFrameSize = (code: string, { w, h }: FrameSize): string => code.replace(SIZE, (_all, width, _w, wUnit = '', between, _h, hUnit = '') => `${width}${w}${wUnit}${between}${h}${hUnit}`);

export const sizeOfFrameSource = (code: string): FrameSize | null => {
  const found = SIZE.exec(code);

  return found ? { w: Number(found[2]), h: Number(found[5]) } : null;
};

const HEADING = /<h1\b[^>]*>([\s\S]*?)<\/h1>/;
const TAG = /<[^>]*>|\{[^}]*\}/g;
const MAX_HEADING = 48;

export const headingOfFrameSource = (code: string): string | null => {
  const found = HEADING.exec(code);
  const text = (found?.[1] ?? '').replace(TAG, ' ').replace(/\s+/g, ' ').trim();

  return text ? text.slice(0, MAX_HEADING) : null;
};

export const frameSource = (size: FrameSize): string => sourceOf(FrameFlavor.React, size);
