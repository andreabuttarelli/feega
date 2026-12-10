import { describe, expect, it } from 'vitest';
import { deviceOf } from './device';

const CHROME_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const EDGE = `${CHROME_MAC} Edg/125.0.2535.51`;
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0';
const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const headers = (ua: string, extra: Record<string, string> = {}) => new Headers({ 'user-agent': ua, ...extra });

describe('deviceOf', () => {
  it('reads family and major version from the user agent', () => {
    expect(deviceOf(headers(CHROME_MAC))).toEqual({ browser: 'chrome', browser_major: 126, form_factor: 'desktop' });
    expect(deviceOf(headers(EDGE))).toMatchObject({ browser: 'edge', browser_major: 125 });
    expect(deviceOf(headers(FIREFOX))).toMatchObject({ browser: 'firefox', browser_major: 127 });
    expect(deviceOf(headers(SAFARI_IPHONE))).toMatchObject({ browser: 'safari', browser_major: 17 });
  });

  it('takes the form factor from the client hint first', () => {
    expect(deviceOf(headers(CHROME_MAC, { 'sec-ch-ua-mobile': '?1' })).form_factor).toBe('mobile');
  });

  it('tells phones from tablets', () => {
    expect(deviceOf(headers(SAFARI_IPHONE)).form_factor).toBe('mobile');
    expect(deviceOf(headers(IPAD)).form_factor).toBe('tablet');
    expect(deviceOf(headers(ANDROID_TABLET)).form_factor).toBe('tablet');
  });

  it('falls back to other when the agent is unknown or absent', () => {
    expect(deviceOf(new Headers())).toEqual({ browser: 'other', browser_major: null, form_factor: 'desktop' });
    expect(deviceOf(headers('curl/8.0'))).toMatchObject({ browser: 'other', browser_major: null });
  });

  it('never returns the raw user agent', () => {
    expect(JSON.stringify(deviceOf(headers(CHROME_MAC)))).not.toContain('Mozilla');
  });
});
