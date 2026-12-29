import { BoardsRefusal } from './types';

export enum LoadState {
  Ready = 'ready',
  NoConnection = 'no-connection',
  NotFound = 'not-found',
  Failed = 'failed'
}

export type Loaded<T> = { state: LoadState.Ready; data: T } | { state: Exclude<LoadState, LoadState.Ready> };

const STATE_OF: Record<string, Exclude<LoadState, LoadState.Ready>> = {
  [BoardsRefusal.NoConnection]: LoadState.NoConnection,
  [BoardsRefusal.NotFound]: LoadState.NotFound,
  invalid_project: LoadState.NotFound,
  project_not_found: LoadState.NotFound
};

export async function loadBoards<T>(send: typeof fetch, url: string): Promise<Loaded<T>> {
  const response = await send(url).catch(() => null);
  const body = await response?.json().catch(() => null);
  if (response?.ok && body) {
    return { state: LoadState.Ready, data: body as T };
  }

  return { state: STATE_OF[body?.error] ?? LoadState.Failed };
}
