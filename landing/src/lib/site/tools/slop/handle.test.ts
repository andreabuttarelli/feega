import { describe, expect, it } from 'vitest';
import { createHandler, Outcome } from './handle';
import { createRateLimiter } from './rate-limit';
import type { Fetcher, RawResponse } from './fetch';
import type { Resolver } from './guard';

const resolve: Resolver = async (host) => (host.startsWith('private') ? ['10.0.0.9'] : ['93.184.216.34']);
const page = (body: string): RawResponse => ({ status: 200, headers: { 'content-type': 'text/html' }, body: `<html><body>${body}</body></html>` });

const make = (routes: Record<string, RawResponse>, limit = 5) => {
  const calls: string[] = [];
  const fetcher: Fetcher = async (url) => {
    calls.push(url.href);
    return routes[url.href] ?? { status: 404, headers: {}, body: '' };
  };
  const handle = createHandler({ fetcher, resolve, limiter: createRateLimiter({ limit, windowMs: 60_000 }) });

  return { handle, calls };
};

describe('the check handler', () => {
  it('stays idle with no address', async () => {
    const { handle, calls } = make({});

    expect(await handle({ target: null, ip: '1.1.1.1' })).toEqual({ outcome: Outcome.Idle });
    expect(await handle({ target: '   ', ip: '1.1.1.1' })).toEqual({ outcome: Outcome.Idle });
    expect(calls).toEqual([]);
  });

  it('returns a report for a reachable page', async () => {
    const { handle } = make({ 'https://shop.test/': page('<h1>Unlock seamless robust workflows</h1><p>Elevate everything</p>') });
    const result = await handle({ target: 'shop.test', ip: '1.1.1.1' });

    expect(result.outcome).toBe(Outcome.Report);
    if (result.outcome === Outcome.Report) {
      expect(result.report.findings.map((f) => f.id)).toContain('stock-words');
    }
  });

  it('explains a refusal without a request', async () => {
    const { handle, calls } = make({});
    const result = await handle({ target: 'http://private.test/', ip: '1.1.1.1' });

    expect(result).toMatchObject({ outcome: Outcome.Refused, refusal: 'private-address' });
    expect(calls).toEqual([]);
  });

  it('turns an unreadable page into a refusal', async () => {
    const { handle } = make({});

    expect(await handle({ target: 'https://shop.test/', ip: '1.1.1.1' })).toMatchObject({ outcome: Outcome.Refused, refusal: 'bad-status' });
  });

  it('limits one visitor and spares another', async () => {
    const { handle, calls } = make({ 'https://shop.test/': page('<p>some plain text</p>') }, 2);

    await handle({ target: 'shop.test', ip: '9.9.9.9' });
    await handle({ target: 'shop.test', ip: '9.9.9.9' });
    const blocked = await handle({ target: 'shop.test', ip: '9.9.9.9' });
    const other = await handle({ target: 'shop.test', ip: '8.8.4.4' });

    expect(blocked).toMatchObject({ outcome: Outcome.Limited });
    expect(blocked.outcome === Outcome.Limited && blocked.retryAfterSec).toBeGreaterThan(0);
    expect(other.outcome).toBe(Outcome.Report);
    expect(calls).toHaveLength(3);
  });

  it('does not count an empty submit against the limit', async () => {
    const { handle } = make({ 'https://shop.test/': page('<p>some plain text</p>') }, 1);

    await handle({ target: null, ip: '5.5.5.5' });

    expect((await handle({ target: 'shop.test', ip: '5.5.5.5' })).outcome).toBe(Outcome.Report);
  });
});
