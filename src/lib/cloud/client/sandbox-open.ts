import { Phase, type View } from './sandbox-view';

export const AUTO_RETRIES = 1;
export const RETRY_WAIT_MS = 4000;
export const MAX_REOPENS = 2;

const STARTS_FROM: ReadonlySet<string | null> = new Set([null, 'stopped', 'failed', 'deleted']);

const SERVING_STATES: ReadonlySet<string | null> = new Set(['running', 'warning']);

export enum Step {
  Show = 'show',
  Retry = 'retry'
}

export type Next = { step: Step; waitMs: number };

export enum Failure {
  Request = 'request',
  Machine = 'machine'
}

export type Spent = Record<Failure, number>;

export const NONE_SPENT: Spent = { [Failure.Request]: 0, [Failure.Machine]: 0 };

export const spend = (spent: Spent, failure: Failure): Spent => ({ ...spent, [failure]: spent[failure] + 1 });

export const failureOf = ({ problem, opening }: { problem: View | null; opening: boolean }): Failure => (problem && !opening ? Failure.Request : Failure.Machine);

export const startsByItself = ({ state, member }: { state: string | null; member: boolean }): boolean => member && STARTS_FROM.has(state);

export function nextStepOf({ view, member, retries, startedHere }: { view: View; member: boolean; retries: number; startedHere: boolean }): Next {
  const retryable = member && startedHere && view.phase === Phase.Failed && retries < AUTO_RETRIES;

  return retryable ? { step: Step.Retry, waitMs: RETRY_WAIT_MS } : { step: Step.Show, waitMs: 0 };
}

export const opensOnArrival = (input: { state: string | null; member: boolean }): boolean => startsByItself(input) || (input.member && SERVING_STATES.has(input.state));

export const reopensAfterStop = ({ was, now, member }: { was: string | null; now: string | null; member: boolean }): boolean => member && was === 'stopping' && STARTS_FROM.has(now);

export const staysAsleep = ({ state, member, reopens }: { state: string | null; member: boolean; reopens: number }): boolean => startsByItself({ state, member }) && reopens < MAX_REOPENS;
