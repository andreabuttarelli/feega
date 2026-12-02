import { describe, expect, it } from 'vitest';
import { memoryAccountStore, type Account } from '../../inspect/src/host/account';
import { SignInEnd, type SignInDeps, type SignInOutcome } from '../../inspect/src/host/sign-in';
import { SignInMode } from './args';
import { runSignIn } from './sign-in-cli';

const ACCOUNT: Account = { access_token: 'secret-access', refresh_token: 'secret-refresh', expires_at: 9, user: { id: 'u1', email: 'a@b.co' } };

function setup(outcome: SignInOutcome) {
  const said: string[] = [];
  const opened: string[] = [];
  const store = memoryAccountStore();
  const run = (deps: SignInDeps) => {
    deps.openBrowser('https://oh.feega.app/cli/callback?cli_port=1');
    return Promise.resolve(outcome);
  };
  const result = runSignIn({ say: (line) => void said.push(line), openBrowser: (url) => void opened.push(url), store, signIn: run, deviceSignIn: async () => ({ end: SignInEnd.Timeout }), signal: new AbortController().signal, mode: SignInMode.Browser });
  return { result, said, opened, store };
}

describe('npx feega sign-in', () => {
  it('stores the account, greets by email and exits 0', async () => {
    const run = setup({ end: SignInEnd.Done, account: ACCOUNT });

    expect(await run.result).toBe(0);
    expect(await run.store.read()).toEqual(ACCOUNT);
    expect(run.said.join('\n')).toContain('a@b.co');
  });

  it('opens the browser and prints the address in case it does not open', async () => {
    const run = setup({ end: SignInEnd.Done, account: ACCOUNT });
    await run.result;

    expect(run.opened).toEqual(['https://oh.feega.app/cli/callback?cli_port=1']);
    expect(run.said.join('\n')).toContain('https://oh.feega.app/cli/callback?cli_port=1');
  });

  it('never prints a token', async () => {
    const run = setup({ end: SignInEnd.Done, account: ACCOUNT });
    await run.result;

    expect(run.said.join('\n')).not.toMatch(/secret-(access|refresh)/);
  });

  it.each([SignInEnd.Timeout, SignInEnd.Cancelled] as const)('exits 1 and stores nothing on %s', async (end) => {
    const run = setup({ end });

    expect(await run.result).toBe(1);
    expect(await run.store.read()).toBeNull();
  });
});

describe('npx feega sign-in modes', () => {
  const deps = (browser: SignInOutcome, device: SignInOutcome, mode: SignInMode) => {
    const used: string[] = [];
    const said: string[] = [];
    const store = memoryAccountStore();
    const result = runSignIn({
      say: (line) => void said.push(line),
      openBrowser: () => undefined,
      store,
      mode,
      signal: new AbortController().signal,
      signIn: async () => (used.push('browser'), browser),
      deviceSignIn: async () => (used.push('device'), device)
    });
    return { result, used, said, store };
  };

  it('--device goes straight to the code and never starts the local listener', async () => {
    const run = deps({ end: SignInEnd.Timeout }, { end: SignInEnd.Done, account: ACCOUNT }, SignInMode.Device);

    expect(await run.result).toBe(0);
    expect(run.used).toEqual(['device']);
    expect(await run.store.read()).toEqual(ACCOUNT);
  });

  it('falls back to the code when the browser does not reach the computer in time', async () => {
    const run = deps({ end: SignInEnd.Timeout }, { end: SignInEnd.Done, account: ACCOUNT }, SignInMode.Browser);

    expect(await run.result).toBe(0);
    expect(run.used).toEqual(['browser', 'device']);
    expect(run.said.join('\n')).toContain('code');
  });

  it('does not fall back after a sign-in or a cancel', async () => {
    const done = deps({ end: SignInEnd.Done, account: ACCOUNT }, { end: SignInEnd.Timeout }, SignInMode.Browser);
    const cancelled = deps({ end: SignInEnd.Cancelled }, { end: SignInEnd.Done, account: ACCOUNT }, SignInMode.Browser);

    expect(await done.result).toBe(0);
    expect(await cancelled.result).toBe(1);
    expect(done.used).toEqual(['browser']);
    expect(cancelled.used).toEqual(['browser']);
  });
});
