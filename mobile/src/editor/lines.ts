import { SessionFailure } from './session';

export enum Phase {
  Opening = 'opening',
  Loading = 'loading',
  Ready = 'ready',
  Stuck = 'stuck',
  Failed = 'failed'
}

export const READY_PATIENCE_MS = 25_000;

const LINES: Record<Phase.Opening | Phase.Loading | Phase.Stuck, string> = {
  [Phase.Opening]: 'opening',
  [Phase.Loading]: 'opening',
  [Phase.Stuck]: 'Still loading. This can take a moment.'
};

const FAILURE_LINES: Record<SessionFailure, string> = {
  [SessionFailure.Offline]: 'No connection. Check your internet, then try again.',
  [SessionFailure.Refused]: 'You cannot open this project. Ask its team for access.',
  [SessionFailure.Server]: 'The project could not open. Try again in a moment.'
};

export const PAGE_FAILED_LINE = 'No connection. Check your internet, then try again.';

export const lineOf = (phase: Exclude<Phase, Phase.Ready | Phase.Failed>, name: string): string =>
  phase === Phase.Stuck ? LINES[phase] : `${LINES[phase]} ${name}`.trim();

export const failureLine = (failure: SessionFailure): string => FAILURE_LINES[failure];
