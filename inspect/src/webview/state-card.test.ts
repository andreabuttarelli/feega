import { describe, expect, it } from 'vitest';
import { StateKind, StateWay } from '../host/route-states';
import { Act } from './branch-path';
import { Context } from './flow-context';
import { NodeKind, treeOf } from './flow-tree';
import { NOT_FOUND_ROUTE } from './page-states';
import { planOf, targetOf } from './state-card';
import type { BranchSnap } from './canvas-snaps';

const STEP = { src: 'cal.svelte:4:5', nth: 0, act: Act.Click, role: 'button', name: 'Add', opens: 'menu' };

const branch = (over: Partial<BranchSnap> = {}): BranchSnap => ({ id: 'b1', parent: null, label: 'Add', kind: 'menu', src: 'cal.svelte:4:5', step: STEP, x: 0, y: 0, w: 10, h: 10, url: 'data:x', height: 100, capped: false, ...over });

const nodeOf = (state: { kind: StateKind; way: StateWay }) => treeOf('/', [state], undefined)[0];

describe('planOf a branch', () => {
  it('replays the click path and holds the result', () => {
    const [node] = treeOf('/', undefined, [branch()]);

    expect(planOf(node)).toMatchObject({ steps: [STEP], hold: true, data: null, forced: null, context: null });
  });

  it('chains the clicks through the parent', () => {
    const second = { ...STEP, src: 'cal.svelte:9:1', name: 'New event', role: 'menuitem' };
    const nodes = treeOf('/', undefined, [branch(), branch({ id: 'b2', parent: 'b1', label: 'New event', step: second })]);

    expect(planOf(nodes[1])!.steps).toEqual([STEP, second]);
  });

  it('has no plan when the path is not known', () => {
    const [node] = treeOf('/', undefined, [branch({ step: null })]);

    expect(planOf(node)).toBeNull();
  });
});

describe('planOf a state', () => {
  it('answers the data requests for loading, error and empty', () => {
    expect(planOf(nodeOf({ kind: StateKind.Loading, way: StateWay.Data }))).toMatchObject({ data: StateKind.Loading, hold: false });
    expect(planOf(nodeOf({ kind: StateKind.Empty, way: StateWay.Data }))).toMatchObject({ data: StateKind.Empty });
    expect(planOf(nodeOf({ kind: StateKind.Error, way: StateWay.Data }))).toMatchObject({ data: StateKind.Error });
  });

  it('forces the state a library can switch', () => {
    expect(planOf(nodeOf({ kind: StateKind.SignedIn, way: StateWay.Force }))).toMatchObject({ forced: StateKind.SignedIn });
  });

  it('shows signed in and signed out in their own context when no library does it', () => {
    expect(planOf(nodeOf({ kind: StateKind.SignedIn, way: StateWay.None }))).toMatchObject({ context: Context.SignedIn, forced: null });
    expect(planOf(nodeOf({ kind: StateKind.SignedOut, way: StateWay.None }))).toMatchObject({ context: Context.SignedOut });
  });

  it('has no plan for a state nothing in the code can show', () => {
    expect(planOf(nodeOf({ kind: StateKind.Loading, way: StateWay.None }))).toBeNull();
  });

  it('visits the not found page', () => {
    const node = nodeOf({ kind: StateKind.NotFound, way: StateWay.Visit });

    expect(planOf(node)).toMatchObject({ visit: true });
    expect(targetOf(node, '/about')).toBe(NOT_FOUND_ROUTE);
  });
});

describe('targetOf', () => {
  it('is the page the card belongs to for everything else', () => {
    const [node] = treeOf('/', undefined, [branch()]);

    expect(node.kind).toBe(NodeKind.Branch);
    expect(targetOf(node, '/about')).toBe('/about');
  });
});
