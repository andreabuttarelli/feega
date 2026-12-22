import { FetchFailed } from './fetcher';

const NOT_FOUND = 404;
const REFUSED = new Set([403, 429]);

export function plainReason(error: unknown, source: string): string {
  if (error instanceof FetchFailed && error.status === NOT_FOUND) {
    return `Could not find ${source}. Check the name and the version.`;
  }
  if (error instanceof FetchFailed && REFUSED.has(error.status)) {
    return `GitHub or npm is refusing requests right now. Try again later.`;
  }
  if (error instanceof FetchFailed) {
    return `Could not download ${source} (error ${error.status}).`;
  }
  if (error instanceof TypeError) {
    return 'Could not reach the network. Check your connection and try again.';
  }

  return (error as Error).message;
}
