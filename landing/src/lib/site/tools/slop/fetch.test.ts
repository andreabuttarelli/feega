import { describe, expect, it } from 'vitest';
import { CheckError, Refusal, type Resolver } from './guard';
import { fetchFollowing, type Fetcher, type RawResponse } from './fetch';

const PUBLIC = '93.184.216.34';
const resolver: Resolver = async (host) => (host.startsWith('private') ? ['10.0.0.9'] : host === 'gone.test' ? [] : [PUBLIC]);

const page = (body: string, extra: Partial<RawResponse> = {}): RawResponse => ({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body, ...extra });
const redirect = (to: string, status = 302): RawResponse => ({ status, headers: { location: to }, body: '' });

const serving = (routes: Record<string, RawResponse>): { fetcher: Fetcher; calls: string[] } => {
  const calls: string[] = [];
  const fetcher: Fetcher = async (url) => {
    calls.push(url.href);
    return routes[url.href] ?? { status: 404, headers: {}, body: '' };
  };

  return { fetcher, calls };
};

const run = (routes: Record<string, RawResponse>, start: string, kind: 'html' | 'css' = 'html') => {
  const { fetcher, calls } = serving(routes);
  const signal = new AbortController().signal;

  return { result: fetchFollowing(new URL(start), { fetcher, resolve: resolver, signal }, kind), calls };
};

const refusalOf = async (promise: Promise<unknown>): Promise<Refusal | null> => {
  try {
    await promise;
    return null;
  } catch (error) {
    return error instanceof CheckError ? error.refusal : Promise.reject(error);
  }
};

describe('fetching with redirects', () => {
  it('returns the body and the final url', async () => {
    const { result } = run({ 'https://example.com/': page('<p>hi</p>') }, 'https://example.com/');

    expect(await result).toEqual({ url: 'https://example.com/', body: '<p>hi</p>' });
  });

  it('follows a redirect to another public page', async () => {
    const { result, calls } = run({ 'https://a.test/': redirect('https://b.test/x'), 'https://b.test/x': page('ok') }, 'https://a.test/');

    expect((await result).url).toBe('https://b.test/x');
    expect(calls).toEqual(['https://a.test/', 'https://b.test/x']);
  });

  it('follows a relative redirect', async () => {
    const { result } = run({ 'https://a.test/old': redirect('/new'), 'https://a.test/new': page('ok') }, 'https://a.test/old');

    expect((await result).url).toBe('https://a.test/new');
  });

  it('never requests a redirect that lands on a private address', async () => {
    const { result, calls } = run({ 'https://a.test/': redirect('http://private.test/admin') }, 'https://a.test/');

    expect(await refusalOf(result)).toBe(Refusal.PrivateAddress);
    expect(calls).toEqual(['https://a.test/']);
  });

  it('never requests a redirect to a metadata ip literal', async () => {
    const { result, calls } = run({ 'https://a.test/': redirect('http://169.254.169.254/latest/meta-data') }, 'https://a.test/');

    expect(await refusalOf(result)).toBe(Refusal.PrivateAddress);
    expect(calls).toHaveLength(1);
  });

  it('never follows a redirect to another scheme', async () => {
    const { result } = run({ 'https://a.test/': redirect('file:///etc/passwd') }, 'https://a.test/');

    expect(await refusalOf(result)).toBe(Refusal.BadScheme);
  });

  it('never follows a redirect to an odd port', async () => {
    const { result } = run({ 'https://a.test/': redirect('https://b.test:22/') }, 'https://a.test/');

    expect(await refusalOf(result)).toBe(Refusal.BadPort);
  });

  it('gives up on a redirect loop', async () => {
    const { result } = run({ 'https://a.test/': redirect('https://a.test/') }, 'https://a.test/');

    expect(await refusalOf(result)).toBe(Refusal.TooManyRedirects);
  });

  it('refuses a private start url before any request', async () => {
    const { result, calls } = run({}, 'http://private.test/');

    expect(await refusalOf(result)).toBe(Refusal.PrivateAddress);
    expect(calls).toEqual([]);
  });

  it('refuses a redirect with no location', async () => {
    const { result } = run({ 'https://a.test/': { status: 302, headers: {}, body: '' } }, 'https://a.test/');

    expect(await refusalOf(result)).toBe(Refusal.BadStatus);
  });

  it('refuses an error status', async () => {
    const { result } = run({}, 'https://a.test/missing');

    expect(await refusalOf(result)).toBe(Refusal.BadStatus);
  });

  it('refuses a page that is not html', async () => {
    const { result } = run({ 'https://a.test/': page('{}', { headers: { 'content-type': 'application/json' } }) }, 'https://a.test/');

    expect(await refusalOf(result)).toBe(Refusal.NotHtml);
  });

  it('takes a stylesheet served as text', async () => {
    const { result } = run({ 'https://a.test/s.css': page('a{}', { headers: { 'content-type': 'text/css' } }) }, 'https://a.test/s.css', 'css');

    expect((await result).body).toBe('a{}');
  });
});
