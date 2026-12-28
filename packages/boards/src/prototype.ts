import { sourceOf, type FrameFlavor } from './frame-flavor';
import type { FrameSize } from './frame';
import { ItemKind, type Board, type Item } from './model';

const EMPTY_MARK = 'data-feega-empty="1"';
const HEADLINE = 'Headline';
const SUPPORTING = 'One line of supporting text';
const UNSAFE_TEXT = /[<>{}`$\\]/g;

const plain = (text: string): string => text.replace(UNSAFE_TEXT, '');

export const emptyDirection = (flavor: FrameFlavor, size: FrameSize, name: string, idea: string): string => sourceOf(flavor, size).replace(HEADLINE, plain(name)).replace(SUPPORTING, plain(idea)).replace('<div', `<div ${EMPTY_MARK}`);

export enum DirectionState {
  Empty = 'empty',
  Drawing = 'drawing',
  Ready = 'ready',
  Broken = 'broken'
}

export enum SourceKind {
  Frame = 'frame',
  Variant = 'variant',
  Page = 'page',
  Proposal = 'proposal'
}

export type Source = { kind: SourceKind; ref: string };

export type Direction = { id: string; name: string; idea: string; state: DirectionState; isNow: boolean; source: Source; picture?: string; facts?: unknown[] };

export type Prototype = { id: string; board: string; title: string; directions: Direction[] };

const isDirection = (item: Item): boolean => item.kind === ItemKind.Frame && (item.idea !== undefined || item.now === true);

export const stateOf = (item: Item, broken: ReadonlySet<string> = new Set()): DirectionState => (broken.has(item.id) ? DirectionState.Broken : item.content.includes(EMPTY_MARK) ? DirectionState.Drawing : item.content.trim() === '' ? DirectionState.Empty : DirectionState.Ready);

export const directionOfItem = (board: string, item: Item, broken: ReadonlySet<string> = new Set()): Direction => ({
  id: item.id,
  name: item.name ?? item.id,
  idea: item.idea ?? '',
  state: stateOf(item, broken),
  isNow: item.now === true,
  source: { kind: SourceKind.Frame, ref: `${board}/${item.id}` }
});

export const prototypeOf = (board: Board, broken: ReadonlySet<string> = new Set()): Prototype | null => {
  const directions = board.items.filter(isDirection).map((item) => directionOfItem(board.id, item, broken));

  return directions.length ? { id: board.id, board: board.id, title: board.title, directions } : null;
};

export const DIRECTIONS_RULE = 'To explore, make a direction: feega_board_item_add with kind frame and idea, the direction in one line of your own words, a name, and device (phone, tablet, desktop or none). Feega draws the device frame and lands the directions side by side; the frame starts empty and named, so add each direction before you draw it, then fill it with feega_board_item_update. The size comes from the device (phone 390x844, tablet 820x1180, desktop 1280x800): the root element fills it. One call adds one direction; how many, and how they differ, is your call, unless the person gave a number. Make them truly different, not one recoloured. Real names, texts and numbers for the theme, never Lorem ipsum. A direction is usable: one click on it uses it, Esc leaves; keep state in the frame so screens, lists and buttons work. A frame for a web prototype with an iOS look is a web prototype, not an iOS app: say so. Call feega_board_check before you say it is done: it returns the facts of every frame (errors, cut text, contrast) and you judge. When the person changes an existing page, work on that page, not on a direction.';
