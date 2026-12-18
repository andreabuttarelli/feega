import type { Flow, FlowFork } from '../host/flow-record';
import type { Replayed } from './flow-replay';
import { Fault, type Failure } from './flow-status';

export enum BranchKind {
  Ready = 'ready',
  Refused = 'refused'
}

export type BranchPlan = { kind: BranchKind.Ready; shared: Flow; from: FlowFork } | { kind: BranchKind.Refused; message: string };

export type Outcome = { flow: Flow; replayed: Replayed };

export type RunFlow = (flow: Flow) => Promise<Replayed>;

const FIRST_DRAWN = 1;

const MESSAGES = {
  nested: 'A branch can only fork from a main flow. One level for now.',
  missing: 'That step is not in the flow anymore.'
};

export const parentOf = (flow: Flow, flows: Flow[]): Flow | null => {
  if (!flow.from) {
    return null;
  }
  const parent = flows.find((one) => one.slug === flow.from!.flow);

  return parent && !parent.from ? parent : null;
};

export const branchesOf = (parent: Flow, flows: Flow[]): Flow[] => (parent.from ? [] : flows.filter((flow) => parentOf(flow, flows) === parent));

export function branchPlan(flows: Flow[], slug: string, step: number): BranchPlan {
  const flow = flows.find((one) => one.slug === slug);
  if (!flow || step < 1 || step > flow.steps.length) {
    return { kind: BranchKind.Refused, message: MESSAGES.missing };
  }
  if (flow.from) {
    return { kind: BranchKind.Refused, message: MESSAGES.nested };
  }

  return { kind: BranchKind.Ready, shared: { ...flow, steps: flow.steps.slice(0, step - 1) }, from: { flow: slug, step } };
}

const sharedCount = (branch: Flow): number => branch.from!.step - 1;

const withParentSteps = (parent: Flow, branch: Flow): Flow => ({ ...branch, start: parent.start, steps: [...parent.steps.slice(0, sharedCount(branch)), ...branch.steps] });

const brokenShared = (index: number): Failure => ({ index: FIRST_DRAWN, fault: Fault.Shared, shared: index + 1 });

export const unreachable = (failure: Failure): string => `Broken at shared step ${failure.index + 1}`;

function inBranch(failure: Failure | null, branch: Flow): Failure | null {
  if (!failure) {
    return null;
  }
  const shared = sharedCount(branch);
  if (failure.index < shared) {
    return brokenShared(failure.index);
  }

  return { ...failure, index: Math.max(failure.index - shared, FIRST_DRAWN) };
}

export async function replayBranch(parent: Flow, branch: Flow, run: RunFlow): Promise<Replayed> {
  const shared = sharedCount(branch);
  const done = await run(withParentSteps(parent, branch));
  const fromBranch = <T>(byStep: Record<number, T>) => Object.fromEntries(Object.entries(byStep).filter(([index]) => Number(index) >= shared).map(([index, value]) => [Number(index) - shared, value]));
  const images = fromBranch(done.images);

  const external = (done.external ?? []).filter((index) => index >= shared).map((index) => index - shared);

  return { images, external, boxes: fromBranch(done.boxes ?? {}), failure: inBranch(done.failure, branch) };
}

export async function replayFamily(parent: Flow, branches: Flow[], run: RunFlow): Promise<Outcome[]> {
  const own = await run(parent);
  const outcomes: Outcome[] = [{ flow: parent, replayed: own }];

  for (const branch of branches) {
    const index = own.failure?.index;
    if (index !== undefined && index < sharedCount(branch)) {
      outcomes.push({ flow: branch, replayed: { images: {}, failure: brokenShared(index) } });
      continue;
    }
    outcomes.push({ flow: branch, replayed: await replayBranch(parent, branch, run) });
  }

  return outcomes;
}
