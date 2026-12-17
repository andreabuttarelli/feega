import { afterEach, describe, expect, it, vi } from 'vitest';
import { BRIDGE_READY, LOGGED_IN, LOGIN } from '../messages';
import { accountLogin } from './account-login';

const ACCOUNT = { email: 'demo@example.com', password: 'pw' };

afterEach(() => document.querySelectorAll('iframe').forEach((frame) => frame.remove()));

const frameNow = () => document.querySelector('iframe')!;

const hear = (data: Record<string, unknown>) => window.dispatchEvent(new MessageEvent('message', { data, source: frameNow().contentWindow as MessageEventSource }));

describe('accountLogin', () => {
  it('signs in on the login page, in a frame nobody sees, and reports it worked', async () => {
    const done = accountLogin('http://127.0.0.1:5000/', '/login', ACCOUNT, { timeoutMs: 500 });
    const frame = frameNow();
    const post = vi.spyOn(frame.contentWindow!, 'postMessage');

    hear({ type: BRIDGE_READY, path: '/login' });
    const sent = post.mock.calls[0][0] as { type: string; id: number; account: unknown };
    hear({ type: LOGGED_IN, id: sent.id, ok: true });

    expect(frame.getAttribute('src')).toBe('http://127.0.0.1:5000/login');
    expect(sent).toMatchObject({ type: LOGIN, account: ACCOUNT });
    expect(await done).toBe(true);
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('reports a login page it could not fill', async () => {
    const done = accountLogin('http://127.0.0.1:5000/', '/login', ACCOUNT, { timeoutMs: 500 });
    const post = vi.spyOn(frameNow().contentWindow!, 'postMessage');

    hear({ type: BRIDGE_READY, path: '/login' });
    hear({ type: LOGGED_IN, id: (post.mock.calls[0][0] as { id: number }).id, ok: false });

    expect(await done).toBe(false);
  });

  it('counts a page that reloads away from the login page as signed in', async () => {
    const done = accountLogin('http://127.0.0.1:5000/', '/login', ACCOUNT, { timeoutMs: 500 });

    hear({ type: BRIDGE_READY, path: '/login' });
    hear({ type: BRIDGE_READY, path: '/dashboard' });

    expect(await done).toBe(true);
  });

  it('keeps waiting when the login page only reloads', async () => {
    const done = accountLogin('http://127.0.0.1:5000/', '/login', ACCOUNT, { timeoutMs: 500 });

    hear({ type: BRIDGE_READY, path: '/login' });
    hear({ type: BRIDGE_READY, path: '/login' });
    hear({ type: BRIDGE_READY, path: '/dashboard' });

    expect(await done).toBe(true);
  });

  it('gives up when the page never answers', async () => {
    expect(await accountLogin('http://127.0.0.1:5000/', '/login', ACCOUNT, { timeoutMs: 30 })).toBe(false);
  });
});
