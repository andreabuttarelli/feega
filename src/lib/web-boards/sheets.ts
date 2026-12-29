import type { Item, ItemKind, Placement } from '../../../packages/boards/src/model';
import { diffSheets, EditKind, type BoardEdits, type ItemEdit, type Sheet } from './edits';

export type Overs = Record<string, string>;

export const placementOf = ({ content: _content, ...placed }: Item): Placement => placed;

const rebasedOn = (server: Sheet, edit: ItemEdit): ItemEdit => {
  if (edit.kind === EditKind.Remove) {
    return { ...edit, content: server.versions[edit.id] ?? '' };
  }

  return edit.kind === EditKind.Change && edit.content ? { ...edit, content: { ...edit.content, was: server.versions[edit.id] ?? '' } } : edit;
};

const idOfEdit = (edit: ItemEdit): string => (edit.kind === EditKind.Add ? edit.item.id : edit.id);

export function ownEdits(server: Sheet, ground: Sheet, local: Sheet): BoardEdits {
  const there = new Set(server.items.map((one) => one.id));
  const edits = diffSheets(ground, local);

  return { ...edits, items: edits.items.filter((one) => one.kind === EditKind.Add || there.has(idOfEdit(one))).map((one) => rebasedOn(server, one)) };
}

export function oversOf(server: Sheet, ground: Sheet, edits: BoardEdits): Overs {
  return Object.fromEntries(edits.items.flatMap((one) => (one.kind === EditKind.Change && one.content && ground.versions[one.id] !== server.versions[one.id] ? [[one.id, ground.versions[one.id]]] : [])));
}

const writesContent = (edit: ItemEdit): boolean => edit.kind !== EditKind.Change || edit.content !== undefined;

export const contentIds = (edits: BoardEdits): Set<string> => new Set(edits.items.filter(writesContent).map(idOfEdit));

const placedOnly = (edit: ItemEdit): ItemEdit[] => (edit.kind === EditKind.Change ? [{ ...edit, content: undefined, item: undefined }] : []);

export const withoutContent = (edits: BoardEdits, ids: Set<string>): BoardEdits => ({ ...edits, items: edits.items.flatMap((one) => (writesContent(one) && ids.has(idOfEdit(one)) ? placedOnly(one) : [one])) });

export function outdone(own: BoardEdits, over: Overs): Set<string> {
  return new Set(own.items.flatMap((one) => (one.kind === EditKind.Change && one.content && over[one.id] === one.content.now ? [one.id] : [])));
}

export function caughtUp(base: Sheet, sent: BoardEdits | null, server: Sheet): Sheet {
  const arrived = (sent?.items ?? []).flatMap((one) => (one.kind === EditKind.Change && one.content && server.versions[one.id] === one.content.now ? [[one.id, one.content.now]] : []));

  return { ...base, versions: { ...base.versions, ...Object.fromEntries(arrived) } };
}

export function against(edits: BoardEdits, before: Sheet, ground: Sheet): BoardEdits {
  const untouched = (id: string): boolean => ground.versions[id] === before.versions[id];

  return { ...edits, items: edits.items.map((one) => (untouched(idOfEdit(one)) ? rebasedOn(ground, one) : one)) };
}

const shasIn = (edit: ItemEdit): string[] => (edit.kind === EditKind.Add ? [edit.content] : edit.kind === EditKind.Change && edit.content ? [edit.content.now] : []);

export const shasOf = (edits: BoardEdits): string[] => [...new Set(edits.items.flatMap(shasIn))];

export type Written = { kind: ItemKind; sha: string };

export function writtenIn(edits: BoardEdits): Written[] {
  const found = edits.items.flatMap((one) => {
    const item = one.kind === EditKind.Remove ? undefined : one.item;

    return item ? shasIn(one).map((sha) => ({ kind: item.kind, sha })) : [];
  });

  return [...new Map(found.map((one) => [one.sha, one])).values()];
}

export function batchOf(edits: BoardEdits, sizeOf: (sha: string) => number, limit: number): BoardEdits {
  const seen = new Set<string>();
  let room = limit;
  const items: ItemEdit[] = [];
  for (const one of edits.items) {
    const size = shasIn(one).reduce((sum, sha) => sum + (seen.has(sha) ? 0 : sizeOf(sha)), 0);
    if (size > room && items.length > 0) {
      return { items };
    }
    shasIn(one).forEach((sha) => seen.add(sha));
    room -= size;
    items.push(one);
  }

  return edits;
}
