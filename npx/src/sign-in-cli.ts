import type { AccountStore } from '../../inspect/src/host/account';
import { SignInEnd, signIn as browserSignIn, type SignInDeps, type SignInOutcome } from '../../inspect/src/host/sign-in';

export type SignInCli = {
  say: (line: string) => void;
  openBrowser: (url: string) => unknown;
  store: AccountStore;
  signal: AbortSignal;
  appUrl?: string;
  signIn?: (deps: SignInDeps) => Promise<SignInOutcome>;
};

export async function runSignIn({ say, openBrowser, store, signal, appUrl, signIn = browserSignIn }: SignInCli): Promise<number> {
  say('feega: opening your browser to sign in…');

  const outcome = await signIn({
    signal,
    appUrl,
    openBrowser: (url) => {
      say(`feega: if it does not open, visit ${url}`);
      return openBrowser(url);
    }
  });

  if (outcome.end !== SignInEnd.Done) {
    say('feega: sign-in did not finish. Run it again to retry.');
    return 1;
  }

  await store.write(outcome.account);
  say(`feega: signed in as ${outcome.account.user.email}`);

  return 0;
}
