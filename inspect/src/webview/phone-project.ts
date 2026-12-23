import { ItemKind } from '../../../packages/boards/src/model';
import { pageNameOf } from './phone';

export type ProjectItem = { id: string; name: string; note: string; current: boolean; image: string | null };

export const SEARCH_OVER = 12;

type PageFact = { route: string; current: boolean; dynamic?: boolean };
type BoardFact = { id: string; title: string; items: { kind: ItemKind; content: string }[] };
type FlowFact = { slug: string; name: string };

const countNote = (count: number): string => (count === 0 ? 'empty' : count === 1 ? '1 item' : `${count} items`);

export const pageItems = (pages: PageFact[], imageOf: (route: string) => string | null): ProjectItem[] =>
  pages.filter((page) => !page.dynamic).map((page) => ({ id: page.route, name: pageNameOf(page.route), note: page.route, current: page.current, image: imageOf(page.route) }));

export const boardItems = (boards: BoardFact[], open: string | null): ProjectItem[] =>
  boards.map((board) => ({ id: board.id, name: board.title, note: countNote(board.items.length), current: board.id === open, image: board.items.find((item) => item.kind === ItemKind.Image)?.content ?? null }));

export const flowItems = (flows: FlowFact[]): ProjectItem[] => flows.map((flow) => ({ id: flow.slug, name: flow.name, note: '', current: false, image: null }));

export const searchShown = (count: number): boolean => count > SEARCH_OVER;

export function searchItems(items: ProjectItem[], query: string): ProjectItem[] {
  const wanted = query.trim().toLowerCase();

  return wanted === '' ? items : items.filter((item) => `${item.name} ${item.note}`.toLowerCase().includes(wanted));
}
