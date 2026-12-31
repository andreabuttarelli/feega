import { parseComponent } from '../../../packages/boards/src/component';
import type { Reply } from '../../../packages/boards/src/files';
import { Inner, KINDS } from '../../../packages/boards/src/kinds';
import { BOARDS_DIR, ItemKind, type Item } from '../../../packages/boards/src/model';
import type { Place } from '@feega/live-edit/move-node';
import { RowState, type LayerNode, type Source } from '../messages';

export enum Load {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed'
}

export type ItemTree = { load: Load; rows: LayerNode[]; stamp: string; reason: string; misses?: number };

export type LiveRows = { item: string; rows: LayerNode[] };

type Described = { name: string; tag: string };

const PAGE_FILES = new Set(['(html)', '(page)']);
const FIRST_LINE = 1;
const FIRST_COL = 1;

export const itemSource = (board: string, item: Pick<Item, 'source'>): Source => ({ file: `${BOARDS_DIR}/${board}/${item.source}`, line: FIRST_LINE, col: FIRST_COL });

export const unwrapped = (nodes: LayerNode[]): LayerNode[] => nodes.flatMap((node) => (node.source === null ? [] : PAGE_FILES.has(node.source.file) ? unwrapped(node.children) : [node]));

const mentions = (nodes: LayerNode[], file: string): boolean => nodes.some((node) => node.source?.file === file || mentions(node.children, file));

export function frameRowsOf(live: LayerNode[], file: string): LayerNode[] | null {
  const rows = unwrapped(live);

  return mentions(rows, file) ? rows : null;
}

const FIRST_VARIANT_LINE = 2;

export const innerFileOf = (board: string, item: Item): string => (item.kind === ItemKind.Component ? (parseComponent(item.content)?.file ?? itemSource(board, item).file) : itemSource(board, item).file);

const flatten = (nodes: LayerNode[]): LayerNode[] => nodes.flatMap((node) => (node.source === null ? flatten(node.children) : [node]));

export function componentRowsOf(live: LayerNode[], file: string): LayerNode[] | null {
  const rows = flatten(live);

  return mentions(rows, file) ? rows : null;
}

export function variantOfSource(board: string, items: Item[], source: Source): { item: string; variant: number } | null {
  const host = items.find((item) => item.kind === ItemKind.Component && itemSource(board, item).file === source.file);

  return host && source.line >= FIRST_VARIANT_LINE ? { item: host.id, variant: source.line - FIRST_VARIANT_LINE } : null;
}

const STATES: Record<Load, { state?: RowState }> = {
  [Load.Loading]: { state: RowState.Loading },
  [Load.Ready]: {},
  [Load.Failed]: { state: RowState.Failed }
};

export const LOADING: ItemTree = { load: Load.Loading, rows: [], stamp: '', reason: '' };

function innerOf(item: Item, tree: ItemTree, live: LiveRows | null): Pick<LayerNode, 'children' | 'state' | 'note'> {
  const rows = live?.item === item.id && live.rows.length > 0 ? live.rows : tree.rows;

  return { children: rows, ...STATES[tree.load], ...(tree.load === Load.Failed && { note: tree.reason, retryId: item.id }) };
}

const RENAMABLE = new Set([ItemKind.Frame, ItemKind.View]);

const hasInner = (item: Item): boolean => KINDS[item.kind].inner !== Inner.None;

function variantNodes(board: string, item: Item, inner: Pick<LayerNode, 'children'>): LayerNode[] {
  const spec = parseComponent(item.content);
  const own = itemSource(board, item);
  const roots = inner.children;
  const split = spec !== null && roots.length === spec.variants.length && roots.length > 1;

  return (spec?.variants ?? []).map((variant, at) => ({ name: variant.name, tag: 'variant', display: 'block', direction: '', position: 'static', source: { ...own, line: FIRST_VARIANT_LINE + at }, component: false, count: 1, instance: 0, children: split ? [roots[at]] : roots }));
}

export function boardNodes(board: { id: string; items: Item[] }, trees: Record<string, ItemTree>, live: LiveRows | null, describe: (item: Item) => Described): LayerNode[] {
  return [...board.items].reverse().map((item) => {
    const { name, tag } = describe(item);
    const inner = hasInner(item) ? innerOf(item, trees[item.id] ?? LOADING, live) : { children: [] };

    const shown = item.kind === ItemKind.Component ? { ...inner, children: variantNodes(board.id, item, inner) } : inner;

    return { name, tag, ...((RENAMABLE.has(item.kind) || item.kind === ItemKind.Component) && { renameId: item.id }), display: 'block', direction: '', position: 'static', source: itemSource(board.id, item), component: false, count: 1, instance: 0, ...shown };
  });
}

export function settled(reply: Reply, before: ItemTree): ItemTree {
  if (!reply.ok) {
    return { ...before, load: Load.Failed, reason: reply.reason };
  }
  const tree = reply.tree;
  if (!tree) {
    return { ...before, load: Load.Failed, reason: 'No tree' };
  }
  if (!tree.ok) {
    return { ...before, load: Load.Failed, stamp: tree.stamp, reason: tree.reason };
  }

  return before.load === Load.Ready && before.stamp === tree.stamp ? before : { load: Load.Ready, rows: tree.rows, stamp: tree.stamp, reason: '' };
}

const MAX_MISSES = 3;
const NO_ANSWER = 'The page did not answer';

export function unanswered(before: ItemTree | undefined): ItemTree {
  const misses = (before?.misses ?? 0) + 1;

  return { load: misses >= MAX_MISSES ? Load.Failed : Load.Loading, rows: before?.rows ?? [], stamp: '', reason: NO_ANSWER, misses };
}

export enum BoardsPart {
  All = 'all',
  Layers = 'layers'
}

export type InnerActions = {
  select: (item: string, source: Source, instance: number, e?: MouseEvent) => void;
  edit: (item: string, source: Source, instance: number) => void;
  hover: (item: string | null, source: Source | null, instance: number) => void;
  move: (from: Source, to: Source, place: Place) => void;
  remove: (source: Source, instance: number) => void;
  name: (source: Source, name: string) => void;
  toggle: (flag: 'hidden' | 'locked', source: Source) => void;
  context: (item: string, source: Source, instance: number, at: { x: number; y: number }) => void;
};

export async function answered<T>(ask: () => Promise<T | null>, attempts: number): Promise<T | null> {
  for (let left = attempts; left > 0; left--) {
    const reply = await ask();
    if (reply) {
      return reply;
    }
  }

  return null;
}
