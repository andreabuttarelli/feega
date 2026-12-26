import type { PageState } from '../host/route-state-types';
import { StateKind, StateWay } from '../host/route-state-types';
import { Act, pathOf, type PathStep } from './branch-path';
import type { BranchSnap } from './canvas-snaps';
import type { FlowEdge, Rect } from './flows';

export enum NodeKind {
  State = 'state',
  Branch = 'branch'
}

export type TreeNode = { key: string; route: string; kind: NodeKind; label: string; parent: string; way: StateWay | null; box: Rect | null; src: string | null; url: string | null; height: number | null; capped: boolean; path: PathStep[] | null };

const STATE_LABELS: Record<StateKind, string> = {
  [StateKind.Loading]: 'Loading',
  [StateKind.Error]: 'Error',
  [StateKind.NotFound]: 'Not found (whole project)',
  [StateKind.Empty]: 'Empty',
  [StateKind.SignedIn]: 'Signed in',
  [StateKind.SignedOut]: 'Signed out'
};

const ACT_LABELS: Record<Act, string> = { [Act.Click]: 'Click', [Act.Hover]: 'Hover' };
const DEFAULT_ACT = Act.Click;

function depthOf(all: BranchSnap[], one: BranchSnap): number {
  let depth = 1;
  for (let at = one.parent; at !== null; depth++) {
    at = all.find((b) => b.id === at)?.parent ?? null;
  }

  return depth;
}

const stateKey = (route: string, kind: StateKind) => `${route}::state:${kind}`;

const branchKey = (route: string, id: string) => `${route}::branch:${id}`;

const stateNode = (route: string, state: PageState): TreeNode => ({ key: stateKey(route, state.kind), route, kind: NodeKind.State, label: STATE_LABELS[state.kind], parent: route, way: state.way === StateWay.None ? null : state.way, box: null, src: null, url: null, height: null, capped: false, path: null });

const branchNode = (route: string, one: BranchSnap, all: BranchSnap[]): TreeNode => ({
  key: branchKey(route, one.id),
  route,
  kind: NodeKind.Branch,
  label: `${depthOf(all, one)} ${ACT_LABELS[one.step?.act ?? DEFAULT_ACT]} '${one.label}'`,
  parent: one.parent === null ? route : branchKey(route, one.parent),
  way: null,
  box: { x: one.x, y: one.y, w: one.w, h: one.h },
  src: one.src,
  url: one.url,
  height: one.height,
  capped: one.capped,
  path: pathOf(all, one.id)
});

export const treeOf = (route: string, states: PageState[] | undefined, branches: BranchSnap[] | undefined): TreeNode[] => [...(states ?? []).map((state) => stateNode(route, state)), ...(branches ?? []).map((one, _, all) => branchNode(route, one, all))];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function chipOf(nodes: TreeNode[]): string | null {
  const states = nodes.filter((node) => node.kind === NodeKind.State).length;
  const branches = nodes.length - states;
  const parts = [states > 0 ? plural(states, 'state', 'states') : null, branches > 0 ? plural(branches, 'branch', 'branches') : null];

  return parts.filter((part) => part !== null).join(' · ') || null;
}

export const treeEdgesOf = (nodes: TreeNode[]): FlowEdge[] => nodes.map((node) => ({ from: node.parent, to: node.key, tree: true, ...(node.box ? { box: node.box } : {}) }));

export const toggleAll = (open: string[], withTree: string[]): string[] => (withTree.length > 0 && withTree.every((route) => open.includes(route)) ? [] : withTree);
