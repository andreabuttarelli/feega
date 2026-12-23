import { ItemKind } from '../../../packages/boards/src/model';
import { agoOf } from './page-trail';
import { pageNameOf } from './phone';

export type ProjectItem = { id: string; name: string; note: string; current: boolean; image: string | null };

export const SEARCH_OVER = 12;
export const WORKING_MS = 60_000;

export type PageEdit = { time: number; agent: boolean };

type PageFact = { route: string; current: boolean; dynamic?: boolean };
type BoardFact = { id: string; title: string; items: { kind: ItemKind; content: string }[] };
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
  boards.map((board) => ({ id: board.id, name: board.title, note: countNote(board.items.length), current: board.id === open, image: board.items.find((item) => item.kind === ItemKind.Image)?.content ?? null }));

export const flowItems = (flows: FlowFact[]): ProjectItem[] => flows.map((flow) => ({ id: flow.slug, name: flow.name, note: '', current: false, image: null }));

export const searchShown = (count: number): boolean => count > SEARCH_OVER;

export function searchItems(items: ProjectItem[], query: string): ProjectItem[] {
  const wanted = query.trim().toLowerCase();

  return wanted === '' ? items : items.filter((item) => `${item.name} ${item.note}`.toLowerCase().includes(wanted));
}
