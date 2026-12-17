import { afterEach, describe, expect, it } from 'vitest';
import { BRIDGE_READY, LOCATION } from '../messages';
import { signedOutLanding } from './gate-probe';

const SETTLE_MS = 20;

afterEach(() => document.querySelectorAll('iframe').forEach((frame) => frame.remove()));

const hear = (data: Record<string, unknown>) => {
  const frame = document.querySelector('iframe')!;
  window.dispatchEvent(new MessageEvent('message', { data, source: frame.contentWindow as MessageEventSource }));
};

describe('signedOutLanding', () => {
  it('loads the page on the signed out address, in a frame nobody sees', async () => {
    const { land, close } = signedOutLanding('http://127.0.0.1:5000/', { settleMs: SETTLE_MS, timeoutMs: 500 });

    const landed = land('/dashboard');
    const frame = document.querySelector('iframe')!;
    hear({ type: BRIDGE_READY, path: '/login' });

    expect(frame.getAttribute('src')).toBe('http://localhost:5000/dashboard');
    expect(frame.getAttribute('aria-hidden')).toBe('true');
    expect(await landed).toBe('/login');
    close();
  });

  it('follows a later change of location, such as a redirect after the page started', async () => {
    const { land, close } = signedOutLanding('http://127.0.0.1:5000/', { settleMs: SETTLE_MS, timeoutMs: 500 });

    const landed = land('/dashboard');
    hear({ type: BRIDGE_READY, path: '/dashboard' });
    hear({ type: LOCATION, path: '/login?next=/dashboard' });

    expect(await landed).toBe('/login');
    close();
  });

  it('gives up when the page never answers', async () => {
    const { land, close } = signedOutLanding('http://127.0.0.1:5000/', { settleMs: SETTLE_MS, timeoutMs: 40 });

    expect(await land('/slow')).toBeNull();
    close();
  });

  it('removes its frame when closed', () => {
    const { land, close } = signedOutLanding('http://127.0.0.1:5000/', { settleMs: SETTLE_MS, timeoutMs: 40 });
    void land('/a');

    close();

    expect(document.querySelector('iframe')).toBeNull();
  });
});
