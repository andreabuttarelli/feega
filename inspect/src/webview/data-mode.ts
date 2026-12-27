export enum DataKind {
  Table = 'table',
  Dashboard = 'dashboard',
  View = 'view'
}

export type DataSelection = { kind: DataKind; id: string };

export type DataEntry = { id: string; title: string };

export type DataViewEntry = DataEntry & { kind: DataKind.Dashboard | DataKind.View; page?: true; icon?: string };

export type DataLists = { tables: DataEntry[]; views: DataViewEntry[] };

export const EMPTY_LINE = 'No tables or views yet.';

export const EMPTY_HINT = 'Ask your agent for a dashboard of your signups, your posts or your traffic.';

export const isEmpty = ({ tables, views }: DataLists): boolean => tables.length === 0 && views.length === 0;

const firstOf = ({ tables, views }: DataLists): DataSelection | null => {
  if (views.length > 0) {
    return { kind: views[0].kind, id: views[0].id };
  }

  return tables.length > 0 ? { kind: DataKind.Table, id: tables[0].id } : null;
};

export const isListed = (selection: DataSelection, { tables, views }: DataLists): boolean => (selection.kind === DataKind.Table ? tables : views.filter((v) => v.kind === selection.kind)).some((e) => e.id === selection.id);

export const keptSelection = (selection: DataSelection | null, lists: DataLists): DataSelection | null => (selection && isListed(selection, lists) ? selection : firstOf(lists));

export function matching({ tables, views }: DataLists, query: string): DataLists {
  const needle = query.trim().toLowerCase();
  const hit = (entry: DataEntry) => entry.title.toLowerCase().includes(needle);

  return needle ? { tables: tables.filter(hit), views: views.filter(hit) } : { tables, views };
}

export function movedBefore(ids: string[], dragged: string, onto: string): string[] {
  const from = ids.indexOf(dragged);
  const to = ids.indexOf(onto);
  if (from < 0 || to < 0 || from === to) {
    return ids;
  }
  const rest = ids.filter((id) => id !== dragged);

  return [...rest.slice(0, to), dragged, ...rest.slice(to)];
}
