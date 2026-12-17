import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { LOGIN, LOGGED_IN, fillLogin } from './login-form.js';

const ACCOUNT = { email: 'demo@example.com', password: 'demo-password' };

function page(html: string) {
  return new JSDOM(`<body>${html}</body>`, { url: 'http://localhost:5173/login', pretendToBeVisual: true }).window as unknown as Window & typeof globalThis;
}

const run = (win: Window, account = ACCOUNT) => new Promise((resolve) => fillLogin(win, account, resolve));

describe('fillLogin', () => {
  it('types the account into the form and submits it', async () => {
    const win = page('<form id="f"><input name="email" type="email"><input name="password" type="password"><button>Log in</button></form>');
    const doc = win.document;
    const sent: string[] = [];
    doc.getElementById('f')!.addEventListener('submit', (e) => (e.preventDefault(), sent.push(`${(doc.querySelector('[name=email]') as HTMLInputElement).value}|${(doc.querySelector('[name=password]') as HTMLInputElement).value}`)));

    const result = await run(win);

    expect(sent).toEqual(['demo@example.com|demo-password']);
    expect(result).toEqual({ ok: true, path: '/login' });
  });

  it('finds a plain username field before the password', async () => {
    const win = page('<form id="f"><input name="q"><input name="username"><input type="password" name="p"></form>');
    const doc = win.document;
    doc.getElementById('f')!.addEventListener('submit', (e) => e.preventDefault());

    await run(win, { email: 'demo', password: 'pw' });

    expect((doc.querySelector('[name=username]') as HTMLInputElement).value).toBe('demo');
    expect((doc.querySelector('[name=q]') as HTMLInputElement).value).toBe('');
  });

  it('says it could not when the page has no password field', async () => {
    const win = page('<p>nothing to sign in to</p>');

    expect(await run(win)).toEqual({ ok: false, path: '/login' });
  });
});

describe('messages', () => {
  it('are bridge messages', () => {
    expect([LOGIN, LOGGED_IN]).toEqual(['feega:login', 'feega:logged-in']);
  });
});
