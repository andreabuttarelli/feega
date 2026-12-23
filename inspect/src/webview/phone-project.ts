import { pageNameOf } from './phone';

export type ProjectItem = { id: string; name: string; note: string; current: boolean };

type PageFact = { route: string; current: boolean; dynamic?: boolean };
type BoardFact = { id: string; title: string };
type FlowFact = { slug: string; name: string };

export const pageItems = (pages: PageFact[]): ProjectItem[] =>
  pages.filter((page) => !page.dynamic).map((page) => ({ id: page.route, name: pageNameOf(page.route), note: page.route, current: page.current }));

export const boardItems = (boards: BoardFact[], open: string | null): ProjectItem[] => boards.map((board) => ({ id: board.id, name: board.title, note: '', current: board.id === open }));

export const flowItems = (flows: FlowFact[]): ProjectItem[] => flows.map((flow) => ({ id: flow.slug, name: flow.name, note: '', current: false }));
