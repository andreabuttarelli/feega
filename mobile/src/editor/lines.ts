import { SessionFailure } from './session';

export enum Phase {
  Opening = 'opening',
  Loading = 'loading',
  Ready = 'ready',
  Stuck = 'stuck',
  Failed = 'failed'
}

export const READY_PATIENCE_MS = 25_000;
export const STUCK_LIMIT_MS = 35_000;

const FAILURE_LINES: Record<SessionFailure, string> = {
  [SessionFailure.Offline]: 'No connection. Check your internet, then try again.',
  [SessionFailure.Refused]: 'You cannot open this project. Ask its team for access.',
  [SessionFailure.Removed]: 'That computer does not accept this device any more. Scan its code again.',
  [SessionFailure.Outdated]: 'Update Feega on that computer, then try again.',
  [SessionFailure.Ended]: 'This session ended. Try again.',
  [SessionFailure.Server]: 'This project did not open. Try again in a moment.'
};

export const PAGE_FAILED_LINE = 'No connection. Check your internet, then try again.';

export const failureLine = (failure: SessionFailure): string => FAILURE_LINES[failure];
