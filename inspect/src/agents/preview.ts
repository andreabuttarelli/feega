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

const SEPARATOR = '--';
const KINDS = new Set<string>(Object.values(PreviewKind));
const PHONE = 'phone';
const ALL_DEVICES = 'all';
const SLASH = '~';

const flat = (part: string): string => part.replaceAll('/', SLASH);
const nested = (part: string): string => part.replaceAll(SLASH, '/');

export function previewFile({ kind, target, extra }: PreviewSpec): string {
  const parts = [kind, flat(target), ...(extra ? [flat(extra)] : [])];

  return `${PREVIEW_DIR}/${parts.join(SEPARATOR)}.png`;
}

export function parsePreviewFile(path: string): PreviewSpec | null {
  const at = path.indexOf(`${PREVIEW_DIR}/`);
  if (at < 0 || !path.endsWith('.png')) {
    return null;
  }
  const [kind, target, extra] = path.slice(at + PREVIEW_DIR.length + 1, -'.png'.length).split(SEPARATOR);
  if (!KINDS.has(kind) || !target) {
    return null;
  }

  return { kind: kind as PreviewKind, target: nested(target), ...(extra ? { extra: nested(extra) } : {}) };
}

export function previewAsk({ kind, target, extra }: PreviewSpec): CanvasShotAsk {
  if (kind === PreviewKind.Board) {
    return { target: CanvasTarget.Board, focus: target };
  }
  if (kind === PreviewKind.Frame) {
    return { target: CanvasTarget.Board, focus: `${target}/${extra}` };
  }

  return { target: CanvasTarget.Page, focus: kind === PreviewKind.Page && extra ? `${target}::${extra}` : target };
}

export function shapeOf({ kind, extra }: PreviewSpec): PreviewShape {
  if (kind === PreviewKind.Frame || kind === PreviewKind.Board) {
    return PreviewShape.Square;
  }

  return kind === PreviewKind.Page && extra === PHONE ? PreviewShape.Tall : PreviewShape.Wide;
}

export const changedSince = (drawnAt: number, changedAt: number | null): boolean => changedAt !== null && changedAt > drawnAt;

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

export function labelOf({ kind, target, extra }: PreviewSpec): string {
  const labels: Record<PreviewKind, string> = {
    [PreviewKind.Page]: `${target}, ${extra}`,
    [PreviewKind.Canvas]: `${target}, all devices`,
    [PreviewKind.Board]: target,
    [PreviewKind.Frame]: `${target} / ${extra}`
  };

  return labels[kind];
}

export function openStepOf({ kind, target, extra }: PreviewSpec): ShowStep {
  if (kind === PreviewKind.Frame || kind === PreviewKind.Board) {
    return { action: ShowAction.Open, kind: ShowKind.Board, target, ...(extra ? { frame: extra } : {}) };
  }

  return { action: ShowAction.Open, kind: ShowKind.Page, target, ...(kind === PreviewKind.Page && extra ? { value: extra } : {}) };
}
