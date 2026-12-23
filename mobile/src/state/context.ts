import type { Attach, BoardRef, BoardItemRef } from '../transport/types';

export const itemsNote = (count: number): string => (count === 1 ? '1 item' : `${count} items`);

export enum Chip {
  Page = 'page',
  Board = 'board',
  File = 'file'
}

export type Context =
  | { kind: Chip.Page; title: string; route: string }
  | { kind: Chip.Board; board: BoardRef; items: BoardItemRef[] }
  | { kind: Chip.File; path: string };

export const MAX_FILES = 10;

const BOARD_HEAD = 'Board: ';
const PAGE_HEAD = 'Page: ';
const NAME_MAX = 40;

export const nameOfItem = (item: BoardItemRef): string => {
  const name = item.name?.trim() || item.content.replace(/\s+/g, ' ').trim();

  return (name || item.kind).slice(0, NAME_MAX);
};

const itemLine = (item: BoardItemRef): string => `- ${item.id} (${item.kind}) "${nameOfItem(item)}" at ${item.x},${item.y} size ${item.w}x${item.h}`;

const boardText = (board: BoardRef, items: BoardItemRef[]): string => {
  const head = `${BOARD_HEAD}${board.title} (${board.id})`;

  return items.length === 0 ? `${head}\nselected: none (${board.items.length} items on the board)` : [head, 'selected:', ...items.map(itemLine)].join('\n');
};

const TEXT: Record<Chip, (context: Context) => string | null> = {
  [Chip.Page]: (context) => (context.kind === Chip.Page ? `${PAGE_HEAD}${context.title} (${context.route})` : null),
  [Chip.Board]: (context) => (context.kind === Chip.Board ? boardText(context.board, context.items) : null),
  [Chip.File]: () => null
};

export const attachOf = (chips: Context[]): Attach => {
  const text = chips.flatMap((chip) => TEXT[chip.kind](chip) ?? []);
  const files = chips.flatMap((chip) => (chip.kind === Chip.File ? [{ name: chip.path.split('/').at(-1) ?? chip.path, path: chip.path }] : []));

  return { context: text.length ? text.join('\n\n') : null, files: files.slice(0, MAX_FILES) };
};

export const labelOf = (chip: Context): string => {
  if (chip.kind === Chip.Page) {
    return chip.title || chip.route;
  }

  if (chip.kind === Chip.Board) {
    return chip.items.length === 0 ? chip.board.title : `${chip.board.title}, ${chip.items.length === 1 ? nameOfItem(chip.items[0]) : `${chip.items.length} items`}`;
  }

  return chip.path.split('/').at(-1) ?? chip.path;
};

export const withChip = (chips: Context[], chip: Context): Context[] => {
  const kept = chips.filter((one) => (chip.kind === Chip.File ? !(one.kind === Chip.File && one.path === chip.path) : one.kind !== chip.kind));
  const files = kept.filter((one) => one.kind === Chip.File).length;

  return chip.kind === Chip.File && files >= MAX_FILES ? kept : [...kept, chip];
};

export const withoutChip = (chips: Context[], chip: Context): Context[] => chips.filter((one) => one !== chip);

const ROUTE = /^[a-z][\w+.-]*:\/\/[^/?#]*(\/[^?#]*)?/i;

export const routeOf = (url: string): string => ROUTE.exec(url)?.[1] ?? '/';
