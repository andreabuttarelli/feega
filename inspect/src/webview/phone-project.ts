import { ItemKind } from '../../../packages/boards/src/model';
import { agoOf } from './page-trail';
import { pageNameOf } from './phone';

export type ProjectItem = { id: string; name: string; note: string; current: boolean; image: string | null; sketch?: SketchBox[] };

export const SEARCH_OVER = 12;
export const WORKING_MS = 60_000;

export type PageEdit = { time: number; agent: boolean };

type PageFact = { route: string; current: boolean; dynamic?: boolean };
type BoardPiece = { kind: ItemKind; content: string; x: number; y: number; w: number; h: number };
type BoardFact = { id: string; title: string; items: BoardPiece[] };

export type SketchBox = { left: number; top: number; width: number; height: number; kind: ItemKind; words: string };

const SKETCH_SIDE = 100;
const SKETCH_WORDS = 4;
const WORDED: ReadonlySet<ItemKind> = new Set([ItemKind.Text, ItemKind.Doc]);

export function sketchOf(items: BoardPiece[]): SketchBox[] {
  if (items.length === 0) {
    return [];
  }

  const minX = Math.min(...items.map((item) => item.x));
  const minY = Math.min(...items.map((item) => item.y));
  const spanX = Math.max(...items.map((item) => item.x + item.w)) - minX;
  const spanY = Math.max(...items.map((item) => item.y + item.h)) - minY;
  const scale = SKETCH_SIDE / Math.max(spanX, spanY);
  const padX = (SKETCH_SIDE - spanX * scale) / 2;
  const padY = (SKETCH_SIDE - spanY * scale) / 2;

  return items.map((item) => ({
    left: padX + (item.x - minX) * scale,
    top: padY + (item.y - minY) * scale,
    width: item.w * scale,
    height: item.h * scale,
    kind: item.kind,
    words: WORDED.has(item.kind) ? item.content.split(/\s+/).filter(Boolean).slice(0, SKETCH_WORDS).join(' ') : ''
  }));
}
type FlowFact = { slug: string; name: string };

const countNote = (count: number): string => (count === 0 ? 'empty' : count === 1 ? '1 item' : `${count} items`);

export function editsOf(changes: { page?: string; time: number; agent?: boolean }[]): Record<string, PageEdit> {
  const latest: Record<string, PageEdit> = {};
  for (const change of changes) {
    if (change.page === undefined || change.time <= (latest[change.page]?.time ?? 0)) {
      continue;
    }
    latest[change.page] = { time: change.time, agent: change.agent === true };
  }

  return latest;
}

function pageNote(edit: PageEdit | null, now: number): string {
  if (edit === null) {
    return '';
  }

  return edit.agent && now - edit.time < WORKING_MS ? 'working now' : agoOf(edit.time, now);
}

export function pageItems(pages: PageFact[], imageOf: (route: string) => string | null, editOf: (route: string) => PageEdit | null, now: number): ProjectItem[] {
  const listed = pages.filter((page) => !page.dynamic);
  const names = listed.map((page) => pageNameOf(page.route));

  return listed.map((page, at) => {
    const shared = names.filter((name) => name === names[at]).length > 1;

    return { id: page.route, name: names[at], note: shared ? page.route : pageNote(editOf(page.route), now), current: page.current, image: imageOf(page.route) };
  });
}

export const boardItems = (boards: BoardFact[], open: string | null): ProjectItem[] =>
  boards.map((board) => ({ id: board.id, name: board.title, note: countNote(board.items.length), current: board.id === open, image: board.items.find((item) => item.kind === ItemKind.Image)?.content ?? null, sketch: sketchOf(board.items) }));

export const flowItems = (flows: FlowFact[]): ProjectItem[] => flows.map((flow) => ({ id: flow.slug, name: flow.name, note: '', current: false, image: null }));

export const searchShown = (count: number): boolean => count > SEARCH_OVER;

export function searchItems(items: ProjectItem[], query: string): ProjectItem[] {
  const wanted = query.trim().toLowerCase();

  return wanted === '' ? items : items.filter((item) => `${item.name} ${item.note}`.toLowerCase().includes(wanted));
}
