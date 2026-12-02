import type { AccountStore } from '../../inspect/src/host/account';
import { deviceSignIn as codeSignIn, type DeviceSignInDeps } from '../../inspect/src/host/device-sign-in';
import { SignInEnd, signIn as browserSignIn, type SignInDeps, type SignInOutcome } from '../../inspect/src/host/sign-in';
import { SignInMode } from './args';

export type SignInCli = {
  say: (line: string) => void;
  openBrowser: (url: string) => unknown;
  store: AccountStore;
  signal: AbortSignal;
  mode: SignInMode;
  appUrl?: string;
  signIn?: (deps: SignInDeps) => Promise<SignInOutcome>;
  deviceSignIn?: (deps: DeviceSignInDeps) => Promise<SignInOutcome>;
};

export const BROWSER_WAIT_MS = 90_000;

export async function runSignIn({ say, openBrowser, store, signal, mode, appUrl, signIn = browserSignIn, deviceSignIn = codeSignIn }: SignInCli): Promise<number> {
  const withCode = () => deviceSignIn({ appUrl, say, openBrowser, signal });
  let outcome: SignInOutcome;

  if (mode === SignInMode.Device) {
    outcome = await withCode();
  } else {
    say('feega: opening your browser to sign in…');
    outcome = await signIn({
      signal,
      appUrl,
      timeoutMs: BROWSER_WAIT_MS,
      openBrowser: (url) => {
        say(`feega: if it does not open, visit ${url}`);
        return openBrowser(url);
      }
    });

    if (outcome.end === SignInEnd.Timeout) {
      say('feega: the browser did not reach this computer. Signing in with a code instead.');
      outcome = await withCode();
    }
  }

  if (outcome.end !== SignInEnd.Done) {
    say('feega: sign-in did not finish. Run it again to retry.');
    return 1;
  }

  await store.write(outcome.account);
  say(`feega: signed in as ${outcome.account.user.email}`);

  return 0;
}
