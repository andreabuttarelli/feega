import type { Reply } from './agent37-provider';

export type Fetcher = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<Reply>;

export const timed =
  (fetcher: Fetcher, timeoutMs: number): Fetcher =>
  (url, init) =>
    fetcher(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
