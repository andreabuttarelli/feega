import { describe, expect, it } from 'vitest';
import { linkOf } from './callback-link';
import { sessionFromCallback } from './callback';

describe('linkOf', () => {
  it('rebuilds an error link from the route params when the app was already open', () => {
    const link = linkOf({ error: 'access_denied', error_description: 'Test denied' }, null);

    expect(sessionFromCallback(link!)).toEqual({ kind: 'error', message: 'Test denied' });
  });

  it('rebuilds a code link from the route params', () => {
    expect(sessionFromCallback(linkOf({ code: 'abc' }, null)!)).toEqual({ kind: 'code', code: 'abc' });
  });

  it('prefers the opened link when there are no params', () => {
    expect(linkOf({}, 'feega-mobile://auth/callback#access_token=a&refresh_token=b')).toBe('feega-mobile://auth/callback#access_token=a&refresh_token=b');
  });

  it('has nothing to finish without params or link', () => {
    expect(linkOf({}, null)).toBeNull();
  });
});
