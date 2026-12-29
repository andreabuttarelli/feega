import type { Flow } from '../host/flow-record';
import { isLoginPath } from '../login-page';

export enum StepStatus {
  NotRun = 'not-run',
  Passed = 'passed',
  Broken = 'broken'
}

export enum Fault {
  NotFound = 'not-found',
  WrongRoute = 'wrong-route',
  Error = 'error',
  Shared = 'shared',
  External = 'external'
}

export enum FlowMark {
  None = 'none',
  Passed = 'passed',
  Broken = 'broken',
  Recheck = 'recheck'
}

export type Failure = { index: number; fault: Fault; expected?: string; got?: string; shared?: number; detail?: string };

export type StepResult = { status: StepStatus; reason?: string; login?: boolean; external?: boolean };

export type Results = Record<string, StepResult>;

const REASONS: Record<Fault, (failure: Failure) => string> = {
  [Fault.NotFound]: () => 'Element not found',
  [Fault.WrongRoute]: ({ got, expected }) => `Reached ${got} instead of ${expected}`,
  [Fault.Error]: ({ detail }) => detail ?? 'The page did not answer',
  [Fault.Shared]: ({ shared }) => `Broken at shared step ${shared}`,
  [Fault.External]: ({ got, detail }) => `${got} is on another site and cannot be pictured. ${detail}`
};

export const MARK_LABELS: Record<FlowMark, string> = {
  [FlowMark.None]: '',
  [FlowMark.Passed]: 'Passed',
  [FlowMark.Broken]: 'Broken',
  [FlowMark.Recheck]: 'Needs recheck'
};

export const stepKey = (slug: string, index: number) => `${slug}#${index}`;

function resultAt(index: number, failure: Failure | null, external: number[]): StepResult {
  if (!failure || index < failure.index) {
    return { status: StepStatus.Passed, ...(external.includes(index) ? { external: true } : {}) };
  }
  if (index === failure.index) {
    return { status: StepStatus.Broken, reason: REASONS[failure.fault](failure), ...(failure.fault === Fault.WrongRoute && failure.got !== undefined && isLoginPath(failure.got) ? { login: true } : {}) };
  }

  return { status: StepStatus.NotRun };
}

export const resultsOf = (flow: Flow, failure: Failure | null, external: number[] = []): Results => Object.fromEntries(flow.steps.map((_, index) => [stepKey(flow.slug, index), resultAt(index, failure, external)]));

const statusesOf = (flow: Flow, results: Results): StepStatus[] => flow.steps.map((_, index) => results[stepKey(flow.slug, index)]?.status ?? StepStatus.NotRun);

export function markOf(flow: Flow, results: Results, stale: ReadonlySet<string>): FlowMark {
  if (stale.has(flow.slug)) {
    return FlowMark.Recheck;
  }
  const statuses = statusesOf(flow, results);
  if (statuses.includes(StepStatus.Broken)) {
    return FlowMark.Broken;
  }

  return statuses.includes(StepStatus.Passed) ? FlowMark.Passed : FlowMark.None;
}

export const marksOf = (flows: Flow[], results: Results, stale: ReadonlySet<string>): Record<string, FlowMark> => Object.fromEntries(flows.map((flow) => [flow.slug, markOf(flow, results, stale)]));
