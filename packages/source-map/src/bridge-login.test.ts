import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installBridge } from './bridge.js';
import { LOGGED_IN, LOGIN } from './login-form.js';

function bridged() {
  const win = new JSDOM('<!doctype html><body><form id="f"><input name="email"><input type="password" name="pw"></form></body>', { url: 'http://localhost:5173/login', pretendToBeVisual: true }).window as unknown as Window & Record<string, any>;
  win.setTimeout = globalThis.setTimeout as unknown as typeof win.setTimeout;
  const sent: Record<string, any>[] = [];
  installBridge(win, { emit: (message: Record<string, unknown>) => sent.push(message) });
  win.document.getElementById('f')!.addEventListener('submit', (e) => e.preventDefault());

  return { win, sent, send: (data: Record<string, unknown>) => win.dispatchEvent(new win.MessageEvent('message', { data })) };
}

describe('the bridge signs in with the account it is given', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('fills the form and answers with the id it was asked with', async () => {
    const { win, send, sent } = bridged();

    send({ type: LOGIN, id: 3, account: { email: 'demo@example.com', password: 'pw' } });
    await vi.runAllTimersAsync();

    expect((win.document.querySelector('[name=email]') as HTMLInputElement).value).toBe('demo@example.com');
    expect(sent.find((m) => m.type === LOGGED_IN)).toMatchObject({ id: 3, ok: true });
  });
});
