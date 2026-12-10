import { missingLocales, type Row, type Table } from '@feega/site-text/i18n-table';

export enum RowFilter {
  All = 'all',
  Missing = 'missing'
}

export type ColumnPrefs = { order: string[]; hidden: string[] };

export type RowQuery = { query: string; filter: RowFilter; columns: string[] };

export type Group = { name: string; rows: Row[] };

export const columnsShown = (prefs: ColumnPrefs): string[] => prefs.order.filter((locale) => !prefs.hidden.includes(locale));

export function reconcile(prefs: ColumnPrefs | null, locales: string[]): ColumnPrefs {
  if (!prefs) {
    return { order: locales, hidden: [] };
  }
  const known = prefs.order.filter((locale) => locales.includes(locale));

  return { order: [...known, ...locales.filter((locale) => !known.includes(locale))], hidden: prefs.hidden.filter((locale) => locales.includes(locale)) };
}

export function toggleColumn(prefs: ColumnPrefs, locale: string): ColumnPrefs {
  if (prefs.hidden.includes(locale)) {
    return { ...prefs, hidden: prefs.hidden.filter((one) => one !== locale) };
  }

  return columnsShown(prefs).length > 1 ? { ...prefs, hidden: [...prefs.hidden, locale] } : prefs;
}

export function moveColumn(prefs: ColumnPrefs, locale: string, step: number): ColumnPrefs {
  const from = prefs.order.indexOf(locale);
  const to = from + step;
  if (from < 0 || to < 0 || to >= prefs.order.length) {
    return prefs;
  }
  const order = [...prefs.order];
  order.splice(to, 0, ...order.splice(from, 1));

  return { ...prefs, order };
}

export function rowsShown(rows: Row[], { query, filter, columns }: RowQuery): Row[] {
  const needle = query.trim().toLowerCase();
  const matches = (row: Row) => !needle || [row.key, ...columns.map((locale) => row.cells[locale]?.value ?? '')].some((text) => text.toLowerCase().includes(needle));
  const lacking = (row: Row) => filter === RowFilter.All || missingLocales(row).some((locale) => columns.includes(locale));

  return rows.filter((row) => matches(row) && lacking(row));
}

export function groupsOf(rows: Row[]): Group[] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
  }

  return [...groups].map(([name, inside]) => ({ name, rows: inside }));
}

export function rowOfCell(table: Table, at: { file: string; key: string }): string | null {
  return table.rows.find((row) => Object.values(row.cells).some((cell) => cell.file === at.file && cell.key === at.key))?.id ?? null;
}
