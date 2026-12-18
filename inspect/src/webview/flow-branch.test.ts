import { describe, expect, it } from 'vitest';
import { StepKind, type Flow } from '../host/flow-record';
import { BranchKind, branchPlan, replayBranch, replayFamily } from './flow-branch';
import type { Replayed } from './flow-replay';
import { Fault } from './flow-status';

const step = (url: string, src: string) => ({ url, kind: StepKind.Click, label: src, src, box: null, image: `x/${src}.webp` });
const main = (): Flow => ({ name: 'Main', slug: 'main', start: '/', viewport: { w: 1, h: 1 }, steps: [step('/', 'm1'), step('/two', 'm2'), step('/three', 'm3'), { ...step('/four', 'm4'), kind: StepKind.Navigate, src: null }] });
const branch = (at: number, slug = 'side'): Flow => ({ name: slug, slug, start: '/', viewport: { w: 1, h: 1 }, from: { flow: 'main', step: at }, steps: [step(['/', '/two', '/three', '/four'][at - 1], `${slug}1`), step('/side', `${slug}2`), { ...step('/end', `${slug}3`), kind: StepKind.Navigate, src: null }] });

const ran = (failing: string[] = []) => {
  const acted: string[] = [];
  const run = async (flow: Flow): Promise<Replayed> => {
    acted.push(flow.steps.map((s) => s.label).join(','));
    const images: Record<number, string> = {};
    for (const [i, s] of flow.steps.entries()) {
      images[i] = `shot-${s.label}`;
      if (failing.includes(s.label)) {
        return { images, failure: { index: i, fault: Fault.NotFound } };
      }
    }

    return { images, failure: null };
  };

  return { run, acted };
};

describe('replayBranch boxes', () => {
  it('numbers the boxes from the branch, like the pictures, and drops the shared steps', async () => {
    const box = (x: number) => ({ x, y: 0, w: 0.1, h: 0.1 });
    const run = async (flow: Flow): Promise<Replayed> => ({ images: {}, boxes: { 0: box(0.1), 1: box(0.2), 2: box(0.3), 3: box(0.4) }, failure: null, external: [] });

    const result = await replayBranch(main(), branch(3), run);

    expect(result.boxes).toEqual({ 0: box(0.3), 1: box(0.4) });
  });
});

describe('branchPlan', () => {
  it('replays the steps before the fork to reach the state it forks from', () => {
    const plan = branchPlan([main()], 'main', 3);

    expect(plan.kind).toBe(BranchKind.Ready);
    expect(plan.kind === BranchKind.Ready && plan.shared.steps.map((s) => s.src)).toEqual(['m1', 'm2']);
    expect(plan.kind === BranchKind.Ready && plan.from).toEqual({ flow: 'main', step: 3 });
  });

  it('needs nothing replayed to fork from the first step', () => {
    const plan = branchPlan([main()], 'main', 1);

    expect(plan.kind === BranchKind.Ready && plan.shared.steps).toEqual([]);
  });

  it('refuses to branch from a branch, with a message that says why', () => {
    const plan = branchPlan([main(), branch(2)], 'side', 2);

    expect(plan.kind).toBe(BranchKind.Refused);
    expect(plan.kind === BranchKind.Refused && plan.message).toMatch(/one level/i);
  });

  it('refuses a step the flow does not have', () => {
    expect(branchPlan([main()], 'main', 9).kind).toBe(BranchKind.Refused);
    expect(branchPlan([main()], 'nope', 1).kind).toBe(BranchKind.Refused);
  });
});

describe('replayBranch', () => {
  it('replays the shared steps, then the steps of the branch, and numbers the pictures from the branch', async () => {
    const { run, acted } = ran();

    const result = await replayBranch(main(), branch(3), run);

    expect(acted).toEqual(['m1,m2,side1,side2,side3']);
    expect(result.failure).toBeNull();
    expect(result.images).toEqual({ 0: 'shot-side1', 1: 'shot-side2', 2: 'shot-side3' });
  });

  it('reports a step of the branch that breaks, by its place in the branch', async () => {
    const { run } = ran(['side2']);

    const result = await replayBranch(main(), branch(3), run);

    expect(result.failure).toEqual({ index: 1, fault: Fault.NotFound });
  });

  it('says a shared step broke, and which one', async () => {
    const { run } = ran(['m2']);

    const result = await replayBranch(main(), branch(3), run);

    expect(result.failure).toEqual({ index: 1, fault: Fault.Shared, shared: 2 });
  });
});

describe('replayFamily', () => {
  it('replays the parent once, then each branch from its fork', async () => {
    const { run, acted } = ran();

    const outcomes = await replayFamily(main(), [branch(2), branch(3, 'other')], run);

    expect(acted).toEqual(['m1,m2,m3,m4', 'm1,side1,side2,side3', 'm1,m2,other1,other2,other3']);
    expect(outcomes.map((o) => [o.flow.slug, o.replayed.failure])).toEqual([['main', null], ['side', null], ['other', null]]);
  });

  it('marks every dependent branch broken at the shared step, without running them again', async () => {
    const { run, acted } = ran(['m2']);

    const outcomes = await replayFamily(main(), [branch(3), branch(4, 'later')], run);

    expect(acted).toEqual(['m1,m2,m3,m4']);
    expect(outcomes.map((o) => [o.flow.slug, o.replayed.failure])).toEqual([
      ['main', { index: 1, fault: Fault.NotFound }],
      ['side', { index: 1, fault: Fault.Shared, shared: 2 }],
      ['later', { index: 1, fault: Fault.Shared, shared: 2 }]
    ]);
  });

  it('still replays a branch whose fork lies before the step that broke', async () => {
    const { run, acted } = ran(['m3']);

    const outcomes = await replayFamily(main(), [branch(3), branch(2, 'early')], run);

    expect(acted).toEqual(['m1,m2,m3,m4', 'm1,m2,side1,side2,side3', 'm1,early1,early2,early3']);
    expect(outcomes.map((o) => o.replayed.failure)).toEqual([{ index: 2, fault: Fault.NotFound }, null, null]);
  });
});
