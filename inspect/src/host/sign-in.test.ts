import { describe, expect, it } from 'vitest';
import { SignInProvider } from '../messages';
import { accountOfBody } from './account';
import { SignInClient, SignInEnd, signIn, signInFromUri } from './sign-in';

const jwt = `h.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'a@b.co' })).toString('base64url')}.s`;
const tokens = { access_token: jwt, refresh_token: 'r', expires_at: 99 };

type Send = (url: string, init: { body: string }) => Promise<Response>;

const exchangeOk: Send = async () => new Response(JSON.stringify({ ...tokens, state: 'unused' }), { status: 200 });

function start(timeoutMs = 5000, send: Send = exchangeOk) {
  const abort = new AbortController();
  const opened = Promise.withResolvers<URL>();
  const outcome = signIn({ appUrl: 'https://oh.feega.app', openBrowser: (url) => opened.resolve(new URL(url)), timeoutMs, newState: () => 'app.s1', signal: abort.signal, send: send as typeof fetch });
  const post = async (state?: string, extra: object = tokens) => {
    const url = await opened.promise;
    return fetch(`http://127.0.0.1:${url.searchParams.get('cli_port')}/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...extra, state: state ?? url.searchParams.get('cli_state') }) });
  };
  return { outcome, opened: opened.promise, post, abort };
}

describe('signIn', () => {
  it('apre il callback del sito con porta e state', async () => {
    const run = start();
    const url = await run.opened;
    expect(`${url.origin}${url.pathname}`).toBe('https://oh.feega.app/cli/callback');
    expect(url.searchParams.get('cli_state')).toMatch(/^app\.s1\.[A-Za-z0-9_-]{43}$/);
    run.abort.abort();
    await run.outcome;
  });

  it('passa il provider scelto nel link del callback', async () => {
    const abort = new AbortController();
    const opened = Promise.withResolvers<URL>();
    const outcome = signIn({ provider: SignInProvider.GitHub, openBrowser: (url) => opened.resolve(new URL(url)), signal: abort.signal });

    expect((await opened.promise).searchParams.get('provider')).toBe('github');
    abort.abort();
    await outcome;
  });

  it('con lo state giusto restituisce l account e chiude il server', async () => {
    const run = start();
    const res = await run.post();
    expect(res.status).toBe(200);
    expect(await run.outcome).toEqual({ end: SignInEnd.Done, account: accountOfBody(tokens) });
    await expect(run.post()).rejects.toThrow();
  });

  it('uno state sbagliato viene rifiutato e il login resta in attesa', async () => {
    const run = start();
    expect((await run.post('evil')).status).toBe(400);
    expect((await run.post()).status).toBe(200);
    expect((await run.outcome).end).toBe(SignInEnd.Done);
  });

  it('un corpo senza token valido viene rifiutato', async () => {
    const run = start();
    expect((await run.post(undefined, { access_token: 'x' })).status).toBe(400);
    run.abort.abort();
    expect((await run.outcome).end).toBe(SignInEnd.Cancelled);
  });

  it('scade dopo il timeout', async () => {
    const run = start(30);
    expect((await run.outcome).end).toBe(SignInEnd.Timeout);
  });

  it('annullare chiude il listener', async () => {
    const run = start();
    await run.opened;
    run.abort.abort();
    expect((await run.outcome).end).toBe(SignInEnd.Cancelled);
    await expect(run.post()).rejects.toThrow();
  });

  it.each([
    [undefined, 'app.'],
    [SignInClient.Extension, 'app.'],
    [SignInClient.Desktop, 'desktop.']
  ])('lo state generato per il client %s inizia con %s e il login lo accetta', async (client, prefix) => {
    const abort = new AbortController();
    const opened = Promise.withResolvers<URL>();
    const outcome = signIn({ openBrowser: (url) => opened.resolve(new URL(url)), signal: abort.signal, client });
    const url = await opened.promise;
    const state = url.searchParams.get('cli_state') as string;
    expect(state.startsWith(prefix)).toBe(true);
    const query = new URLSearchParams({ ...tokens, expires_at: '99', state }).toString();
    expect(signInFromUri(query)).toBe(true);
    expect((await outcome).end).toBe(SignInEnd.Done);
  });

  it('risponde anche su ::1, dove localhost puo risolvere', async () => {
    const run = start();
    const url = await run.opened;
    const port = url.searchParams.get('cli_port');
    const res = await fetch(`http://[::1]:${port}/session`, { method: 'OPTIONS' });
    expect(res.status).toBe(204);
    run.abort.abort();
    await run.outcome;
  });

  it('il preflight dichiara origine, metodi, header e rete privata', async () => {
    const run = start();
    const url = await run.opened;
    const res = await fetch(`http://127.0.0.1:${url.searchParams.get('cli_port')}/session`, { method: 'OPTIONS', headers: { Origin: 'https://oh.feega.app' } });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://oh.feega.app');
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
    expect(res.headers.get('access-control-allow-headers')).toBe('Content-Type');
    expect(res.headers.get('access-control-allow-private-network')).toBe('true');
    expect(res.headers.get('vary')).toBe('Origin');
    run.abort.abort();
    await run.outcome;
  });

  it('accetta l origine www dello stesso sito', async () => {
    const run = start();
    const url = await run.opened;
    const res = await fetch(`http://127.0.0.1:${url.searchParams.get('cli_port')}/session`, { method: 'OPTIONS', headers: { Origin: 'https://www.oh.feega.app' } });
    expect(res.headers.get('access-control-allow-origin')).toBe('https://www.oh.feega.app');
    run.abort.abort();
    await run.outcome;
  });

  it('un URI con lo state giusto completa il login senza listener', async () => {
    const run = start();
    const opened = await run.opened;
    const query = new URLSearchParams({ ...tokens, expires_at: '99', state: opened.searchParams.get('cli_state') as string }).toString();
    expect(signInFromUri(query)).toBe(true);
    expect(await run.outcome).toEqual({ end: SignInEnd.Done, account: accountOfBody(tokens) });
  });

  it('un URI con lo state sbagliato viene rifiutato', async () => {
    const run = start();
    await run.opened;
    expect(signInFromUri(new URLSearchParams({ ...tokens, expires_at: '99', state: 'evil' }).toString())).toBe(false);
    run.abort.abort();
    await run.outcome;
  });

  describe('hand-off by navigation', () => {
    const callback = async (run: ReturnType<typeof start>, query: Record<string, string>) => {
      const url = await run.opened;
      const params = new URLSearchParams({ state: url.searchParams.get('cli_state') as string, ...query });
      return fetch(`http://127.0.0.1:${url.searchParams.get('cli_port')}/callback?${params}`);
    };

    it('scambia il codice con il sito via HTTPS e mostra la pagina di fine', async () => {
      const calls: { url: string; body: Record<string, string> }[] = [];
      const run = start(5000, async (url, init) => {
        calls.push({ url, body: JSON.parse(init.body) });
        return exchangeOk(url, init);
      });

      const res = await callback(run, { code: 'one-time-code' });

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/html');
      expect(await res.text()).toContain('close this tab');
      expect(await run.outcome).toEqual({ end: SignInEnd.Done, account: accountOfBody(tokens) });
      expect(calls[0].url).toBe('https://oh.feega.app/api/v1/cli/exchange');
      expect(calls[0].body.code).toBe('one-time-code');
    });

    it('il verifier inviato al sito corrisponde alla challenge nello state', async () => {
      const { createHash } = await import('node:crypto');
      let verifier = '';
      const run = start(5000, async (url, init) => {
        verifier = JSON.parse(init.body).verifier;
        return exchangeOk(url, init);
      });

      const url = await run.opened;
      await callback(run, { code: 'c' });

      const challenge = (url.searchParams.get('cli_state') as string).split('.')[2];
      expect(createHash('sha256').update(verifier).digest('base64url')).toBe(challenge);
    });

    it('uno state sbagliato non tocca la rete e resta in attesa', async () => {
      let called = false;
      const run = start(5000, async (url, init) => {
        called = true;
        return exchangeOk(url, init);
      });

      const res = await callback(run, { state: 'evil', code: 'c' });

      expect(res.status).toBe(400);
      expect(called).toBe(false);
      run.abort.abort();
      expect((await run.outcome).end).toBe(SignInEnd.Cancelled);
    });

    it('un codice rifiutato dal sito mostra un errore senza token e non completa il login', async () => {
      const run = start(5000, async () => new Response('{}', { status: 403 }));

      const res = await callback(run, { code: 'bad' });

      expect(res.status).toBe(400);
      expect(await res.text()).not.toContain(tokens.access_token);
      run.abort.abort();
      expect((await run.outcome).end).toBe(SignInEnd.Cancelled);
    });

    it('senza codice risponde 400', async () => {
      const run = start();

      expect((await callback(run, {})).status).toBe(400);
      run.abort.abort();
      await run.outcome;
    });
  });
});
