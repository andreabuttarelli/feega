import { describe, expect, it } from 'vitest';
import { accountOfBody } from './account';
import { deviceSignIn } from './device-sign-in';
import { SignInEnd } from './sign-in';

const jwt = `h.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'a@b.co' })).toString('base64url')}.s`;
const tokens = { access_token: jwt, refresh_token: 'r', expires_at: 99 };
const STARTED = { device_code: 'dev-code', user_code: 'BCDF-GHJK', verification_url: 'https://oh.feega.app/cli/device?code=BCDF-GHJK', interval: 5, expires_in: 600 };

type Answer = { status: number; body?: object };

function setup(answers: Answer[], { signal = new AbortController().signal } = {}) {
  const said: string[] = [];
  const opened: string[] = [];
  const slept: number[] = [];
  const calls: { path: string; body: unknown }[] = [];
  const send = (async (url: string, init: { body: string }) => {
    const path = new URL(url).pathname;
    calls.push({ path, body: JSON.parse(init.body) });
    if (path === '/api/v1/cli/device') {
      return new Response(JSON.stringify(STARTED), { status: 200 });
    }
    const answer = answers.shift() ?? { status: 202 };
    return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status });
  }) as unknown as typeof fetch;
  const outcome = deviceSignIn({ appUrl: 'https://oh.feega.app', send, say: (line) => void said.push(line), openBrowser: (url) => void opened.push(url), sleep: async (seconds) => void slept.push(seconds), signal });
  return { outcome, said, opened, slept, calls };
}

describe('deviceSignIn', () => {
  it('prints the code and the link, opens the browser, and polls until approved', async () => {
    const run = setup([{ status: 202 }, { status: 202 }, { status: 200, body: tokens }]);

    expect(await run.outcome).toEqual({ end: SignInEnd.Done, account: accountOfBody(tokens) });
    expect(run.said.join('\n')).toContain('BCDF-GHJK');
    expect(run.said.join('\n')).toContain('https://oh.feega.app/cli/device');
    expect(run.opened).toEqual([STARTED.verification_url]);
    expect(run.slept).toEqual([5, 5, 5]);
    expect(run.calls.filter((c) => c.path.endsWith('/token')).every((c) => (c.body as { device_code: string }).device_code === 'dev-code')).toBe(true);
  });

  it('never prints a token', async () => {
    const run = setup([{ status: 200, body: tokens }]);
    await run.outcome;

    expect(run.said.join('\n')).not.toContain(tokens.access_token);
  });

  it('ends as a timeout when the code expires', async () => {
    const run = setup([{ status: 410 }]);

    expect((await run.outcome).end).toBe(SignInEnd.Timeout);
  });

  it('ends as a timeout when it never gets approved in time', async () => {
    const run = setup(Array.from({ length: 200 }, () => ({ status: 202 })));

    expect((await run.outcome).end).toBe(SignInEnd.Timeout);
  });

  it('stops when cancelled', async () => {
    const abort = new AbortController();
    abort.abort();

    expect((await setup([], { signal: abort.signal }).outcome).end).toBe(SignInEnd.Cancelled);
  });

  it('gives up on a refusal other than pending', async () => {
    const run = setup([{ status: 400 }]);

    expect((await run.outcome).end).toBe(SignInEnd.Timeout);
  });
});
