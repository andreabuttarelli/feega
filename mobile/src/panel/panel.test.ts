import { describe, expect, it } from 'vitest';
import { panelAddress, sessionRequest } from './panel';

describe('panelAddress', () => {
  it('is the app page on the site', () => {
    expect(panelAddress('https://oh.feega.app', undefined, false)).toBe('https://oh.feega.app/app/panel');
  });

  it('takes a local address only in development', () => {
    expect(panelAddress('https://oh.feega.app', 'http://localhost:8097/app/panel', true)).toBe('http://localhost:8097/app/panel');
    expect(panelAddress('https://oh.feega.app', 'http://localhost:8097/app/panel', false)).toBe('https://oh.feega.app/app/panel');
  });
});

describe('sessionRequest', () => {
  it('sends both tokens to the site, never in the address', () => {
    const request = sessionRequest('https://oh.feega.app', { access_token: 'secret-a', refresh_token: 'secret-r' });

    expect(request.url).toBe('https://oh.feega.app/mobile/session');
    expect(request.init.method).toBe('POST');
    expect(request.init.body).toBe(JSON.stringify({ access_token: 'secret-a', refresh_token: 'secret-r' }));
    expect(request.url).not.toContain('secret');
  });
});
