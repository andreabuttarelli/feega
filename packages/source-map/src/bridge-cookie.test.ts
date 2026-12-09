import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { installBridge, SET_COOKIE } from './bridge.js';

function bridged(accepts: (written: string) => boolean) {
  const win = new JSDOM('<body></body>', { url: 'http://127.0.0.1:5173/' }).window;
  const written: string[] = [];
  let stored = '';
  Object.defineProperty(win.document, 'cookie', {
    get: () => stored,
    set: (value: string) => {
      written.push(value);
      stored = accepts(value) ? value.split(';')[0] : stored;
    }
  });
  installBridge(win as unknown as Window, { emit: () => {} });
  const setLocale = () => win.dispatchEvent(new win.MessageEvent('message', { data: { type: SET_COOKIE, name: 'locale', value: 'it' } }));

  return { written, setLocale };
}

describe('the locale cookie set from the preview', () => {
  it('is cross-site, so the editor frame keeps it', () => {
    const { written, setLocale } = bridged(() => true);
    setLocale();

    expect(written).toEqual([expect.stringContaining('SameSite=None; Secure')]);
  });

  it('falls back to Lax where the browser refuses a Secure cookie', () => {
    const { written, setLocale } = bridged((value) => !value.includes('Secure'));
    setLocale();

    expect(written).toHaveLength(2);
    expect(written[1]).toContain('SameSite=Lax');
  });
});
