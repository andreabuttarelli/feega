import { StateKind, StateWay } from '../host/route-state-types';
import type { PathStep } from './branch-path';
import type { CanvasFrame } from './canvas-layout';
import { NodeKind } from './flow-tree';
import { PageStateChoice } from './page-states';
import type { Size } from './sizes';

export type CanvasOpen = { route: string; size: Size; path?: PathStep[]; state?: PageStateChoice; select?: string };

const CHOICES: Record<StateKind, PageStateChoice> = {
  [StateKind.Loading]: PageStateChoice.Loading,
  [StateKind.Error]: PageStateChoice.Error,
  [StateKind.NotFound]: PageStateChoice.NotFound,
  [StateKind.Empty]: PageStateChoice.Empty,
  [StateKind.SignedIn]: PageStateChoice.SignedIn,
  [StateKind.SignedOut]: PageStateChoice.SignedOut
};

const EDITOR_WAYS = [StateWay.Force, StateWay.Visit];

function stateOf(frame: CanvasFrame): PageStateChoice | null {
  const node = frame.variant;
  if (node?.kind !== NodeKind.State || node.way === null || !EDITOR_WAYS.includes(node.way)) {
    return null;
  }

  return CHOICES[node.key.split(':state:')[1] as StateKind] ?? null;
}

export function openOf(frame: CanvasFrame): CanvasOpen | null {
  if (frame.target === null) {
    return null;
  }
  const path = frame.variant?.path;
  const state = stateOf(frame);
  const open: CanvasOpen = { route: frame.target, size: frame.size };

  return { ...open, ...(path ? { path } : {}), ...(state ? { state } : {}) };
}

export type Hit = { label: string; description?: string; enabled: boolean };
