import type { LoadedFlow } from '../host/flow-record';
import { Size } from './sizes';
import { FocusKind, type FlowsFocus } from './flows-focus';
import type { PageRow } from './pages';
import { PageOrder, sortByProblems, type PageProblems } from './site-issues';

export enum ItemKind {
  Header = 'header',
  Flow = 'flow',
  Page = 'page'
}

export type SidebarItem = { kind: ItemKind; label: string; id: string };

const HEADERS = { flows: 'Flows', pages: 'Pages' };

export function sidebarItems(flows: LoadedFlow[], rows: PageRow[]): SidebarItem[] {
  const flowItems = flows.map(({ flow }) => ({ kind: ItemKind.Flow, label: flow.name, id: flow.slug }));
  const pageItems = rows.map((row) => ({ kind: ItemKind.Page, label: row.route, id: row.route }));

  return [
    ...(flowItems.length > 0 ? [{ kind: ItemKind.Header, label: HEADERS.flows, id: HEADERS.flows }, ...flowItems] : []),
    ...(pageItems.length > 0 ? [{ kind: ItemKind.Header, label: HEADERS.pages, id: HEADERS.pages }, ...pageItems] : [])
  ];
}

const FOCUS: Record<ItemKind, (item: SidebarItem) => FlowsFocus | null> = {
  [ItemKind.Header]: () => null,
  [ItemKind.Flow]: (item) => ({ kind: FocusKind.Flow, slug: item.id }),
  [ItemKind.Page]: (item) => ({ kind: FocusKind.Card, key: `${item.id}::${Size.Desktop}` })
};

export const focusOfItem = (item: SidebarItem): FlowsFocus | null => FOCUS[item.kind](item);

export function pagesInOrder(rows: PageRow[], problems: PageProblems[], order: PageOrder): PageRow[] {
  if (order === PageOrder.Canvas) {
    return rows;
  }
  const ranked = sortByProblems(problems).flatMap((page) => rows.find((row) => row.route === page.route) ?? []);

  return [...ranked, ...rows.filter((row) => !ranked.includes(row))];
}
