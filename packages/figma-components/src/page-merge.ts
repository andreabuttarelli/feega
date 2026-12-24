import { PageKind, REMOVED, literalOf, type PageNode } from './page-tree';
import type { WidthClass } from './screens';
import type { Decl } from './tree';

export type FrameTree = { widthClass: WidthClass; root: PageNode };

export type Merged = { root: PageNode; classes: WidthClass[]; warnings: string[] };

const MIN_MATCH = 0.5;
const MATCH_DEPTH = 2;
const HIDDEN: Decl = ['display', { literal: 'none' }];
const SHOWN: Decl = ['display', { literal: 'block' }];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function diff(from: Decl[], to: Decl[]): Decl[] {
  const before = new Map(from.map(([property, value]) => [property, value]));
  const after = new Map(to.map(([property, value]) => [property, value]));
  const changed = to.filter(([property, value]) => !same(before.get(property), value));
  const removed = from.filter(([property]) => !after.has(property)).map(([property]): Decl => [property, { literal: REMOVED }]);

  return [...changed, ...removed];
}

function paths(node: PageNode, prefix: string, depth: number): string[] {
  const own = `${prefix}/${node.key}`;

  return depth === 0 ? [own] : [own, ...node.children.flatMap((child) => paths(child, own, depth - 1))];
}

function similarity(a: PageNode, b: PageNode): number {
  const left = new Set(paths(a, '', MATCH_DEPTH));
  const right = new Set(paths(b, '', MATCH_DEPTH));
  const shared = [...left].filter((path) => right.has(path)).length;

  return shared / new Set([...left, ...right]).size;
}

type Run = { widthClass: WidthClass; last: Map<PageNode, Decl[]>; warnings: string[]; screen: string };

function note(run: Run, node: PageNode, what: string) {
  run.warnings.push(`${run.screen}: "${node.name}" ${what} on ${run.widthClass}, the larger frame's version is kept`);
}

function hide(node: PageNode, run: Run) {
  node.media[run.widthClass] = [HIDDEN];
  run.last.set(node, [...(run.last.get(node) ?? node.decls).filter(([property]) => property !== 'display'), HIDDEN]);
}

function arrived(other: PageNode, run: Run): PageNode {
  const display = literalOf(other.decls, 'display') ? [] : [SHOWN];

  return { ...other, decls: [HIDDEN], media: { [run.widthClass]: [...other.decls, ...display] } };
}

function overlay(base: PageNode, other: PageNode, run: Run) {
  const before = run.last.get(base) ?? base.decls;
  const changes = diff(before, other.decls);
  if (changes.length > 0) {
    base.media[run.widthClass] = changes;
  }
  run.last.set(base, other.decls);
  if (base.kind === PageKind.Text && base.text !== other.text) {
    note(run, base, 'has other text');
  }
  if (base.kind === PageKind.Instance && !same(base.instance?.props, other.instance?.props)) {
    note(run, base, 'has other component values');
  }
  const pairs = pairsOf(base.children, other.children);
  const arrivals = other.children.filter((child) => ![...pairs.values()].includes(child));

  for (const child of base.children) {
    const twin = pairs.get(child);
    twin ? overlay(child, twin, run) : hide(child, run);
  }
  for (const child of arrivals) {
    const at = other.children.indexOf(child);
    const anchor = other.children.slice(0, at).reverse().find((sibling) => [...pairs.values()].includes(sibling));
    const mate = anchor && [...pairs].find(([, twin]) => twin === anchor)?.[0];
    const index = mate ? base.children.indexOf(mate) + 1 : 0;
    const added = arrived(child, run);
    run.last.set(added, added.media[run.widthClass]!);
    base.children.splice(index, 0, added);
  }
}

function pairsOf(mine: PageNode[], theirs: PageNode[]): Map<PageNode, PageNode> {
  const pairs = new Map<PageNode, PageNode>();
  for (const child of mine) {
    const twin = theirs.find((candidate) => candidate.key === child.key);
    twin && pairs.set(child, twin);
  }
  const taken = () => [...pairs.values()];
  const loose = (nodes: PageNode[]) => nodes.filter((node) => node.kind === PageKind.Text);
  const free = loose(theirs).filter((node) => !taken().includes(node));
  for (const child of loose(mine).filter((node) => !pairs.has(node))) {
    const twin = free.shift();
    twin && pairs.set(child, twin);
  }

  return pairs;
}

export function mergeFrames(screen: string, trees: FrameTree[]): Merged {
  const [first, ...others] = trees;
  const root = structuredClone(first!.root);
  const classes = [first!.widthClass];
  const warnings: string[] = [];
  const last = new Map<PageNode, Decl[]>();

  for (const tree of others) {
    if (similarity(root, tree.root) < MIN_MATCH) {
      warnings.push(`${screen}: the ${tree.widthClass} frame does not match the ${first!.widthClass} frame (layer names differ), only ${first!.widthClass} is used`);
      continue;
    }
    overlay(root, tree.root, { widthClass: tree.widthClass, last, warnings, screen });
    classes.push(tree.widthClass);
  }

  return { root, classes, warnings };
}
