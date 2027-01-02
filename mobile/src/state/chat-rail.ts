import { rawIdOf } from '../transport/away';
import type { Rail, RailGroup } from '../transport/types';
import type { HomeRow } from './home-chats';

export type ListEntry = { kind: 'chat'; row: HomeRow; pinned: boolean } | { kind: 'group'; id: string; name: string; rows: HomeRow[]; pinned: boolean };

type Active = { group: RailGroup; rows: HomeRow[] };

const rowsOf = (chats: string[], byId: Map<string, HomeRow>): HomeRow[] => {
  const seen = new Set<string>();
  const found: HomeRow[] = [];

  for (const chat of chats) {
    const row = byId.get(chat);
    if (!row || seen.has(row.thread.id)) {
      continue;
    }

    seen.add(row.thread.id);
    found.push(row);
  }

  return found;
};

const agentOf = (row: HomeRow): string => row.thread.persona ?? row.thread.name ?? row.thread.agent;

const titleOf = (rows: HomeRow[]): string => rows.map(agentOf).join(', ');

const entryOf = (active: Active, pinned: boolean): ListEntry => ({
  kind: 'group',
  id: active.group.id,
  name: active.group.name ?? titleOf(active.rows),
  rows: active.rows,
  pinned
});

export function arranged(rows: HomeRow[], rail: Rail | null): ListEntry[] {
  if (!rail) {
    return rows.map((row): ListEntry => ({ kind: 'chat', row, pinned: false }));
  }

  const byId = new Map<string, HomeRow>();
  for (const row of rows) {
    const raw = rawIdOf(row.thread.id);
    if (!byId.has(raw)) {
      byId.set(raw, row);
    }
    if (!byId.has(row.thread.id)) {
      byId.set(row.thread.id, row);
    }
  }

  const active = new Map<string, Active>();
  const disbanded = new Map<string, HomeRow[]>();
  const claimed = new Map<string, Active>();
  const seenGroups = new Set<string>();

  for (const group of rail.groups) {
    if (seenGroups.has(group.id)) {
      continue;
    }

    seenGroups.add(group.id);
    const members = rowsOf(group.chats, byId).filter((row) => !claimed.has(row.thread.id));
    if (members.length < 2) {
      disbanded.set(group.id, members);
      continue;
    }

    const found: Active = { group, rows: members };
    active.set(group.id, found);
    members.forEach((row) => claimed.set(row.thread.id, found));
  }

  const entries: ListEntry[] = [];
  const shownRows = new Set<string>();
  const shownGroups = new Set<string>();

  for (const pin of rail.pins) {
    const group = active.get(pin);
    if (group) {
      if (shownGroups.has(pin)) {
        continue;
      }

      shownGroups.add(pin);
      group.rows.forEach((row) => shownRows.add(row.thread.id));
      entries.push(entryOf(group, true));
      continue;
    }

    const loose = disbanded.get(pin);
    if (loose) {
      for (const row of loose) {
        if (shownRows.has(row.thread.id) || claimed.has(row.thread.id)) {
          continue;
        }

        shownRows.add(row.thread.id);
        entries.push({ kind: 'chat', row, pinned: true });
      }
      continue;
    }

    const row = byId.get(pin);
    if (!row || shownRows.has(row.thread.id) || claimed.has(row.thread.id)) {
      continue;
    }

    shownRows.add(row.thread.id);
    entries.push({ kind: 'chat', row, pinned: true });
  }

  for (const row of rows) {
    if (shownRows.has(row.thread.id)) {
      continue;
    }

    const group = claimed.get(row.thread.id);
    if (group) {
      if (shownGroups.has(group.group.id)) {
        shownRows.add(row.thread.id);
        continue;
      }

      shownGroups.add(group.group.id);
      group.rows.forEach((each) => shownRows.add(each.thread.id));
      entries.push(entryOf(group, false));
      continue;
    }

    shownRows.add(row.thread.id);
    entries.push({ kind: 'chat', row, pinned: false });
  }

  return entries;
}
