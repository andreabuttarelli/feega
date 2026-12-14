import { describe, expect, it } from 'vitest';
import { Browser } from '../../messages';
import { signInBrowserOf } from './sign-in-browser';

describe('signInBrowserOf', () => {
  it('signs in with an installed Chromium browser when Safari is the default, since Safari drops Secure cookies on http://127.0.0.1', () => {
    expect(signInBrowserOf(Browser.Safari, [Browser.Safari, Browser.Arc, Browser.Chrome])).toBe(Browser.Chrome);
  });

  it('keeps the default browser when it is not Safari', () => {
    expect(signInBrowserOf(Browser.Firefox, [Browser.Chrome, Browser.Firefox])).toBe(Browser.Firefox);
  });

  it('keeps Safari when no Chromium browser is installed', () => {
    expect(signInBrowserOf(Browser.Safari, [Browser.Safari])).toBe(Browser.Safari);
  });
  it('treats an unset default as Safari, the macOS default', () => {
    expect(signInBrowserOf(null, [Browser.Chrome, Browser.Safari])).toBe(Browser.Chrome);
  });
});
