import { describe, expect, it } from 'vitest';
import { privatePages } from './private-pages';

async function cacheAt(pathname: string, own?: string): Promise<string | null> {
  const event = { url: new URL(`https://oh.feega.app${pathname}`) };
  const response = await privatePages({ event, resolve: async () => new Response('ok', own ? { headers: { 'cache-control': own } } : {}) } as never);

  return response.headers.get('cache-control');
}

describe('pages of a signed in person', () => {
  it.each(['/app', '/app/sandbox/x', '/app/p/ada--site', '/s/abc', '/studio', '/studio/shop'])('%s is never kept by the browser', async (path) => {
    expect(await cacheAt(path)).toBe('private, no-store');
  });

  it.each(['/login', '/apple', '/status', '/studios'])('%s is left alone', async (path) => {
    expect(await cacheAt(path)).toBeNull();
  });

  it('keeps what an answer already says', async () => {
    expect(await cacheAt('/s/abc/snapshot/a.png', 'private, max-age=60')).toBe('private, max-age=60');
  });
});
