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

export const stateOf = (item: Item, broken: ReadonlySet<string> = new Set()): DirectionState => (broken.has(item.id) ? DirectionState.Broken : item.content.trim() === '' || item.content.includes(EMPTY_MARK) ? DirectionState.Empty : DirectionState.Ready);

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
