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
  [Phase.Opening]: 'Opening your project',
  [Phase.Loading]: 'Loading the editor',
  [Phase.Stuck]: 'Still loading. This can take a moment.'
};

const FAILURE_LINES: Record<SessionFailure, string> = {
  [SessionFailure.Offline]: 'No connection. Check your internet, then try again.',
  [SessionFailure.Refused]: 'You cannot open this project. Ask its team for access.',
  [SessionFailure.Server]: 'The project could not open. Try again in a moment.'
};

export const PAGE_FAILED_LINE = 'No connection. Check your internet, then try again.';

export const lineOf = (phase: Exclude<Phase, Phase.Ready | Phase.Failed>): string => LINES[phase];

export const failureLine = (failure: SessionFailure): string => FAILURE_LINES[failure];
