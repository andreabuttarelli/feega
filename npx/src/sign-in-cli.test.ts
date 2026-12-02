import { describe, expect, it } from 'vitest';
import { memoryAccountStore, type Account } from '../../inspect/src/host/account';
import { SignInEnd, type SignInDeps, type SignInOutcome } from '../../inspect/src/host/sign-in';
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
  const result = runSignIn({ say: (line) => void said.push(line), openBrowser: (url) => void opened.push(url), store, signIn: run, signal: new AbortController().signal });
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
