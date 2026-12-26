import { StateKind, StateWay } from '../host/route-state-types';
import type { PathStep } from './branch-path';
import { Context } from './flow-context';
import { NodeKind, type TreeNode } from './flow-tree';
import { NOT_FOUND_ROUTE } from './page-states';

export type CardPlan = { steps: PathStep[]; data: string | null; forced: string | null; visit: boolean; context: Context | null; hold: boolean };

const STATE_MARK = ':state:';

const NONE: CardPlan = { steps: [], data: null, forced: null, visit: false, context: null, hold: false };

const OWN_CONTEXT: Partial<Record<StateKind, Context>> = { [StateKind.SignedIn]: Context.SignedIn, [StateKind.SignedOut]: Context.SignedOut };

const stateKindOf = (node: TreeNode) => node.key.split(STATE_MARK)[1] as StateKind;

const PLANS: Record<StateWay, (node: TreeNode) => CardPlan | null> = {
  [StateWay.Data]: (node) => ({ ...NONE, data: stateKindOf(node) }),
  [StateWay.Force]: (node) => ({ ...NONE, forced: stateKindOf(node) }),
  [StateWay.Visit]: () => ({ ...NONE, visit: true }),
  [StateWay.None]: (node) => {
    const context = OWN_CONTEXT[stateKindOf(node)];

    return context ? { ...NONE, context } : null;
  }
};

export function planOf(node: TreeNode): CardPlan | null {
  if (node.kind === NodeKind.Branch) {
    return node.path ? { ...NONE, steps: node.path, hold: true } : null;
  }

  return PLANS[node.way ?? StateWay.None](node);
}

export const targetOf = (node: TreeNode, page: string): string => (planOf(node)?.visit ? NOT_FOUND_ROUTE : page);
