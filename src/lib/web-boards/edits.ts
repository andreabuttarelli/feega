import { cascade } from '../../../inspect/src/webview/board-edit';
import { MAX_NAME, type Placement } from '../../../packages/boards/src/model';

export type Sheet = { title: string; items: Placement[]; versions: Record<string, string> };

export type Fields = { x: number; y: number; w: number; h: number; name: string | null; hidden: boolean; locked: boolean };

export type Mark = Pick<Placement, 'author' | 'direction'>;

export type Swap<T> = { was: T; now: T };

export enum EditKind {
  Add = 'add',
  Change = 'change',
  Remove = 'remove'
}

export type AddEdit = { kind: EditKind.Add; item: Placement; content: string };
export type ChangeEdit = { kind: EditKind.Change; id: string; now: Partial<Fields>; content?: Swap<string>; item?: Placement; mark?: Mark };
export type RemoveEdit = { kind: EditKind.Remove; id: string; content: string };
export type ItemEdit = AddEdit | ChangeEdit | RemoveEdit;

export type BoardEdits = { title?: string; order?: string[]; items: ItemEdit[] };

export enum Clash {
  KeptBoth = 'kept-both',
  StillThere = 'still-there',
  BroughtBack = 'brought-back'
}

export type Conflict = { item: string; copy: string | null; what: Clash };

export type Applied = { sheet: Sheet; conflicts: Conflict[] };

const OTHER_NAME = ' (other version)';
const COPY_GAP = 40;
const ID_CHARS = 10;
const FIELDS: (keyof Fields)[] = ['x', 'y', 'w', 'h', 'name', 'hidden', 'locked'];

export const fieldsOf = (item: Placement): Fields => ({ x: item.x, y: item.y, w: item.w, h: item.h, name: item.name ?? null, hidden: item.hidden === true, locked: item.locked === true });

function changedFields(was: Placement, now: Placement): Partial<Fields> {
  const [before, after] = [fieldsOf(was), fieldsOf(now)];

  return Object.fromEntries(FIELDS.filter((field) => before[field] !== after[field]).map((field) => [field, after[field]]));
}

export function placedWith(item: Placement, now: Partial<Fields>): Placement {
  const { name, hidden, locked, ...box } = { ...fieldsOf(item), ...now };
  const { name: _name, hidden: _hidden, locked: _locked, ...rest } = item;

  return { ...rest, ...box, ...(name && { name }), ...(hidden && { hidden: true as const }), ...(locked && { locked: true as const }) };
}

const markOf = ({ author, direction }: Placement): Mark => ({ author, ...(direction && { direction }) });

function marked(item: Placement, mark: Mark | undefined): Placement {
  if (!mark) {
    return item;
  }
  const { direction: _direction, ...rest } = item;

  return { ...rest, ...mark };
}

const sameOrder = (a: string[], b: string[]): boolean => a.length === b.length && a.every((id, at) => id === b[at]);

function editOf(was: Sheet, now: Sheet, item: Placement): ItemEdit[] {
  const before = was.items.find((one) => one.id === item.id);
  const content = now.versions[item.id] ?? '';
  if (!before) {
    return [{ kind: EditKind.Add, item, content }];
  }

  const fields = changedFields(before, item);
  const old = was.versions[item.id] ?? '';
  const rewritten = old !== content;
  const remarked = JSON.stringify(markOf(before)) !== JSON.stringify(markOf(item));
  if (!rewritten && !remarked && Object.keys(fields).length === 0) {
    return [];
  }

  return [{ kind: EditKind.Change, id: item.id, now: fields, ...(remarked && { mark: markOf(item) }), ...(rewritten && { content: { was: old, now: content }, item }) }];
}

export function diffSheets(was: Sheet, now: Sheet): BoardEdits {
  const kept = new Set(now.items.map((one) => one.id));
  const removed: ItemEdit[] = was.items.filter((one) => !kept.has(one.id)).map((one) => ({ kind: EditKind.Remove, id: one.id, content: was.versions[one.id] ?? '' }));
  const order = now.items.map((one) => one.id);
  const expected = [...was.items.filter((one) => kept.has(one.id)).map((one) => one.id), ...order.filter((id) => !was.items.some((one) => one.id === id))];

  return { ...(was.title !== now.title && { title: now.title }), ...(!sameOrder(order, expected) && { order }), items: [...removed, ...now.items.flatMap((item) => editOf(was, now, item))] };
}

export const isEmpty = (edits: BoardEdits): boolean => edits.title === undefined && edits.order === undefined && edits.items.length === 0;

function siblingOf(sheet: Sheet, item: Placement, content: string): Placement {
  const id = `${item.kind}-${content.slice(0, ID_CHARS)}`;
  const taken = sheet.items.some((one) => one.id === id);
  const free = taken ? `${id}-${sheet.items.length}` : id;

  const spot = cascade(sheet.items, { x: item.x + item.w + COPY_GAP, y: item.y }, item);

  return { ...item, id: free, ...spot, source: `${free}.${item.source.split('.').pop()}`, name: `${(item.name ?? item.id).slice(0, MAX_NAME - OTHER_NAME.length)}${OTHER_NAME}` };
}

const isCopied = (sheet: Sheet, item: Placement, content: string): boolean => sheet.items.some((one) => one.id !== item.id && one.kind === item.kind && sheet.versions[one.id] === content && one.name?.endsWith(OTHER_NAME));

const swapped = (sheet: Sheet, item: Placement, content: string): Sheet => ({ ...sheet, items: sheet.items.map((one) => (one.id === item.id ? item : one)), versions: { ...sheet.versions, [item.id]: content } });

const added = (sheet: Sheet, item: Placement, content: string): Sheet => ({ ...sheet, items: [...sheet.items, item], versions: { ...sheet.versions, [item.id]: content } });

function rewrite(sheet: Sheet, item: Placement, content: Swap<string>): Applied {
  const theirs = sheet.versions[item.id] ?? '';
  const next = swapped(sheet, item, content.now);
  if (theirs === content.now || theirs === content.was || isCopied(sheet, item, theirs)) {
    return { sheet: next, conflicts: [] };
  }

  const copy = siblingOf(sheet, item, theirs);

  return { sheet: added(next, copy, theirs), conflicts: [{ item: item.id, copy: copy.id, what: Clash.KeptBoth }] };
}

function add(sheet: Sheet, { item, content }: AddEdit): Applied {
  const there = sheet.items.find((one) => one.id === item.id);

  return there ? rewrite(sheet, { ...item, source: there.source, kind: there.kind }, { was: content, now: content }) : { sheet: added(sheet, item, content), conflicts: [] };
}

function change(sheet: Sheet, edit: ChangeEdit): Applied {
  const there = sheet.items.find((one) => one.id === edit.id);
  if (there) {
    const placed = marked({ ...placedWith(there, edit.now), source: edit.item?.source ?? there.source }, edit.mark);

    return edit.content ? rewrite(sheet, placed, edit.content) : { sheet: swapped(sheet, placed, sheet.versions[edit.id] ?? ''), conflicts: [] };
  }
  if (!edit.item || !edit.content) {
    return { sheet, conflicts: [] };
  }

  return { sheet: added(sheet, edit.item, edit.content.now), conflicts: [{ item: edit.id, copy: null, what: Clash.BroughtBack }] };
}

function remove(sheet: Sheet, { id, content }: RemoveEdit): Applied {
  const there = sheet.items.some((one) => one.id === id);
  if (there && (sheet.versions[id] ?? '') !== content) {
    return { sheet, conflicts: [{ item: id, copy: null, what: Clash.StillThere }] };
  }
  const { [id]: _gone, ...versions } = sheet.versions;

  return { sheet: { ...sheet, items: sheet.items.filter((one) => one.id !== id), versions }, conflicts: [] };
}

const applyOne = (sheet: Sheet, edit: ItemEdit): Applied => {
  switch (edit.kind) {
    case EditKind.Add:
      return add(sheet, edit);
    case EditKind.Change:
      return change(sheet, edit);
    case EditKind.Remove:
      return remove(sheet, edit);
  }
};

function ordered(items: Placement[], order: string[]): Placement[] {
  const listed = order.flatMap((id) => items.filter((one) => one.id === id));

  return [...listed, ...items.filter((one) => !order.includes(one.id))];
}

export function applyEdits(sheet: Sheet, edits: BoardEdits): Applied {
  let made: Applied = { sheet: { ...sheet, title: edits.title ?? sheet.title }, conflicts: [] };
  for (const edit of edits.items) {
    const next = applyOne(made.sheet, edit);
    made = { sheet: next.sheet, conflicts: [...made.conflicts, ...next.conflicts] };
  }

  return { sheet: edits.order ? { ...made.sheet, items: ordered(made.sheet.items, edits.order) } : made.sheet, conflicts: made.conflicts };
}
