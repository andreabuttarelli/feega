import { ogImageAlt, ogImageUrl } from '../index';
import { Outcome } from './outcome';
import type { Request, Result } from './handle';

export type ReportData = { readonly result: Result; readonly target: string; readonly ogImage?: string; readonly ogAlt?: string };

export type LoadEvent = { readonly url: URL; readonly ip: string; readonly setHeaders: (headers: Record<string, string>) => void };

const SHARED_CACHE = 'public, s-maxage=900, stale-while-revalidate=3600';
const NO_CACHE = 'no-store';

export const createLoad =
  (handler: (request: Request) => Promise<Result>) =>
  async ({ url, ip, setHeaders }: LoadEvent): Promise<ReportData> => {
    const target = url.searchParams.get('url') ?? '';
    const result = await handler({ target, ip });

    if (result.outcome === Outcome.Report) {
      setHeaders({ 'cache-control': SHARED_CACHE });
      return { result, target, ogImage: ogImageUrl(result.report.score), ogAlt: ogImageAlt(result.report.score) };
    }

    setHeaders(result.outcome === Outcome.Limited ? { 'cache-control': NO_CACHE, 'retry-after': String(result.retryAfterSec) } : { 'cache-control': NO_CACHE });

    return { result, target };
  };
