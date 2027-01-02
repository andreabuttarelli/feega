import { readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { accountToken, adoptLegacyAccount, cliSessionPath, liveAccount, readAccountFile, type Account } from '../../../inspect/src/host/account';
import type { SignInProvider } from '../../../inspect/src/messages';
import { SignInClient, SignInEnd, signIn } from '../../../inspect/src/host/sign-in';

const LEGACY_FILE = 'account.bin';

export type AccountPorts = { openBrowser: (url: string) => unknown; decrypt: (data: Buffer) => string; appUrl?: string };

const readLegacy = (path: string, decrypt: AccountPorts['decrypt']): Account | null => {
  try {
    const account = JSON.parse(decrypt(readFileSync(path))) as Account;

    return account?.refresh_token && account.user?.email ? account : null;
  } catch {
    return null;
  }
};

export function sharedAccount(userData: string, ports: AccountPorts, home: string = homedir()) {
  const legacyPath = join(userData, LEGACY_FILE);
  const sessionPath = cliSessionPath(home);
  adoptLegacyAccount(readLegacy(legacyPath, ports.decrypt), sessionPath, () => rmSync(legacyPath, { force: true }));

  const shared = liveAccount(process.env, sessionPath);
  let held = readAccountFile(sessionPath);
  let signing: AbortController | null = null;
  let waiting = false;
  const listeners = new Set<() => void>();

  shared.subscribe?.(() => {
    held = readAccountFile(sessionPath);
    listeners.forEach((listener) => listener());
  });

  return {
    email: () => held?.user.email ?? null,
    userId: () => held?.user.id ?? null,
    token: () => accountToken(shared),
    waiting: () => waiting,
    cancel: () => signing?.abort(),
    follow: (fn: () => void) => {
      listeners.add(fn);
    },
    start: async (changed: () => void, provider?: SignInProvider): Promise<boolean> => {
      signing?.abort();
      const mine = (signing = new AbortController());
      waiting = true;
      changed();
      const outcome = await signIn({ appUrl: ports.appUrl, client: SignInClient.Desktop, openBrowser: ports.openBrowser, signal: mine.signal, provider });
      if (signing === mine) {
        waiting = false;
      }
      if (outcome.end !== SignInEnd.Done) {
        return false;
      }
      held = outcome.account;
      await shared.write(held);
      return true;
    },
    clear: () => {
      signing?.abort();
      waiting = false;
      held = null;
      void shared.clear();
    }
  };
}
