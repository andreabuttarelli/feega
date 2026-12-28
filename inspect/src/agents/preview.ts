import { CanvasTarget, type CanvasShotAsk } from './canvas-shot';
import { ShowAction, ShowKind, type ShowStep } from './show-steps';

export enum PreviewKind {
  Page = 'page',
  Canvas = 'canvas',
  Board = 'board',
  Frame = 'frame'
}

export enum PreviewShape {
  Tall = 'tall',
  Wide = 'wide',
  Square = 'square'
}

export type PreviewSpec = { kind: PreviewKind; target: string; extra?: string };

export const PREVIEW_DIR = '.feega/previews';
export const KEEP_PREVIEWS = 60;
export const BLANK_STILL_CHARS = 200;

const SEPARATOR = '--';
const KINDS = new Set<string>(Object.values(PreviewKind));
const PHONE = 'phone';
const ALL_DEVICES = 'all';
const SLASH = '+';

const flat = (part: string): string => part.replaceAll('/', SLASH);
const nested = (part: string): string => part.replaceAll(SLASH, '/');

export type PreviewRef = PreviewSpec & { stamp: number };

export function previewName({ kind, target, extra }: PreviewSpec, stamp: number): string {
  return [kind, flat(target), flat(extra ?? ''), String(stamp)].join(SEPARATOR) + '.png';
}

export function parsePreviewFile(path: string): PreviewRef | null {
  if (!path.includes(`/${PREVIEW_DIR}/`) || !path.endsWith('.png')) {
    return null;
  }
  const name = path.slice(path.lastIndexOf('/') + 1, -'.png'.length);
  const [kind, target, extra, stamp] = name.split(SEPARATOR);
  if (!KINDS.has(kind) || !target || !/^\d+$/.test(stamp ?? '')) {
    return null;
  }

  return { kind: kind as PreviewKind, target: nested(target), ...(extra ? { extra: nested(extra) } : {}), stamp: Number(stamp) };
}

export function previewAsk({ kind, target, extra }: PreviewSpec): CanvasShotAsk {
  if (kind === PreviewKind.Board) {
    return { target: CanvasTarget.Board, focus: target };
  }
  if (kind === PreviewKind.Frame) {
    return { target: CanvasTarget.Board, focus: `${target}/${extra}` };
  }

  return { target: CanvasTarget.Page, focus: kind === PreviewKind.Page && extra ? `${target}::${extra}` : target, painted: true };
}

export function shapeOf({ kind, extra }: PreviewSpec): PreviewShape {
  if (kind === PreviewKind.Frame) {
    return PreviewShape.Square;
  }

  return kind === PreviewKind.Page && extra === PHONE ? PreviewShape.Tall : PreviewShape.Wide;
}

export const changedSince = (drawnAt: number, changedAt: number | null): boolean => changedAt !== null && changedAt > drawnAt;

export const isBlankStill = (base64: string): boolean => base64.length < BLANK_STILL_CHARS;

export const oldest = (names: string[], keep: number): string[] => [...names].sort((a, b) => (parsePreviewFile(`/${PREVIEW_DIR}/${a}`)?.stamp ?? 0) - (parsePreviewFile(`/${PREVIEW_DIR}/${b}`)?.stamp ?? 0)).slice(0, Math.max(0, names.length - keep));

export function previewSpecOf({ kind, target, frame, value }: ShowStep): PreviewSpec | null {
  if (!target) {
    return null;
  }
  if (kind === ShowKind.Page) {
    return value && value !== ALL_DEVICES ? { kind: PreviewKind.Page, target, extra: value } : { kind: PreviewKind.Canvas, target };
  }
  if (kind === ShowKind.Board) {
    return frame ? { kind: PreviewKind.Frame, target, extra: frame } : { kind: PreviewKind.Board, target };
  }

  return null;
}

const titled = (route: string): string => {
  const last = route.split('/').filter(Boolean).at(-1);

  return last ? last.charAt(0).toUpperCase() + last.slice(1).replaceAll('-', ' ') : 'Home';
};

export function labelOf({ kind, target, extra }: PreviewSpec): string {
  const labels: Record<PreviewKind, string> = {
    [PreviewKind.Page]: `${titled(target)}, ${extra}`,
    [PreviewKind.Canvas]: `${titled(target)}, all devices`,
    [PreviewKind.Board]: target,
    [PreviewKind.Frame]: `${target}, ${extra}`
  };

  return labels[kind];
}

export function openStepOf({ kind, target, extra }: PreviewSpec): ShowStep {
  if (kind === PreviewKind.Frame || kind === PreviewKind.Board) {
    return { action: ShowAction.Open, kind: ShowKind.Board, target, ...(extra ? { frame: extra } : {}) };
  }

  return { action: ShowAction.Open, kind: ShowKind.Page, target, ...(kind === PreviewKind.Page && extra ? { value: extra } : {}) };
}

export function stepOf({ kind, target, extra }: PreviewSpec): ShowStep {
  const present = { action: ShowAction.Present, target };
  if (kind === PreviewKind.Board || kind === PreviewKind.Frame) {
    return { ...present, kind: ShowKind.Board, ...(extra ? { frame: extra } : {}) };
  }

  return { ...present, kind: ShowKind.Page, ...(kind === PreviewKind.Page && extra ? { value: extra } : {}) };
}

export const attachmentNote = (spec: PreviewSpec, path: string | null): string => {
  const what: Record<PreviewKind, string> = {
    [PreviewKind.Page]: `page ${spec.target}, device ${spec.extra}`,
    [PreviewKind.Canvas]: `page ${spec.target}, every device`,
    [PreviewKind.Board]: `board ${spec.target}`,
    [PreviewKind.Frame]: `frame ${spec.extra} of board ${spec.target}`
  };

  return `Attached from the editor: ${what[spec.kind]}${path ? `. Picture: ${path}` : ''}`;
};

export const REFRESH_GAP_MS = 4000;

export const refreshWait = (refreshing: string | null, lastAt: number, now: number): number => (refreshing !== null ? REFRESH_GAP_MS : Math.max(0, REFRESH_GAP_MS - (now - lastAt)));
