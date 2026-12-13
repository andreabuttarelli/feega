import { describe, expect, it } from 'vitest';
import { createLoad } from './load';
import { createHandler } from './handle';
import { createRateLimiter } from './rate-limit';
import type { Fetcher, RawResponse } from './fetch';

const FOUND: RawResponse = { status: 200, headers: { 'content-type': 'text/html' }, body: '<html><body><h1>Unlock seamless robust workflows</h1><p>Elevate the lot</p></body></html>' };
const MISSING: RawResponse = { status: 404, headers: {}, body: '' };

const fetcher: Fetcher = async (url) => (url.href === 'https://shop.test/' ? FOUND : MISSING);

const setup = (limit = 5) => {
  const headers: Record<string, string> = {};
  const handler = createHandler({ fetcher, resolve: async () => ['93.184.216.34'], limiter: createRateLimiter({ limit, windowMs: 60_000 }) });
  const load = createLoad(handler);
  const run = (query: string) => load({ url: new URL(`https://www.feega.app/tools/ai-slop-checker/report${query}`), ip: '1.2.3.4', setHeaders: (h) => Object.assign(headers, h) });

  return { run, headers };
};

describe('the report load', () => {
  it('runs the check from the url param and points the share image at the score', async () => {
    const { run, headers } = setup();
    const data = await run('?url=shop.test');

    expect(data.result.outcome).toBe('report');
    expect(data.target).toBe('shop.test');
    expect(data.ogImage).toMatch(/^https:\/\/www\.feega\.app\/tools\/ai-slop-checker\/og\?score=\d+$/);
    expect(headers['cache-control']).toMatch(/s-maxage/);
  });

  it('shows the form again with no address', async () => {
    const { run } = setup();
    const data = await run('');

    expect(data.result.outcome).toBe('idle');
    expect(data.ogImage).toBeUndefined();
  });

  it('keeps refusals out of the cache', async () => {
    const { run, headers } = setup();
    const data = await run('?url=http://127.0.0.1/');

    expect(data.result.outcome).toBe('refused');
    expect(headers['cache-control']).toBe('no-store');
  });

  it('tells a limited visitor when to come back', async () => {
    const { run, headers } = setup(1);

    await run('?url=shop.test');
    const data = await run('?url=shop.test');

    expect(data.result.outcome).toBe('limited');
    expect(Number(headers['retry-after'])).toBeGreaterThan(0);
    expect(headers['cache-control']).toBe('no-store');
  });
});
