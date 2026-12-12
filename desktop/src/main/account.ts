import { safeStorage, shell } from 'electron';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Account } from '../../../inspect/src/host/account';
import type { SignInProvider } from '../../../inspect/src/messages';
import { SignInClient, SignInEnd, signIn } from '../../../inspect/src/host/sign-in';

const MS_PER_SECOND = 1000;

export function accountStore(userData: string) {
  const path = join(userData, 'account.bin');
  let signing: AbortController | null = null;

  const read = (): Account | null => {
    try {
      return JSON.parse(safeStorage.decryptString(readFileSync(path)));
    } catch {
      return null;
    }
  };

  const write = (account: Account) => {
    if (!safeStorage.isEncryptionAvailable()) {
      return;
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, safeStorage.encryptString(JSON.stringify(account)), { mode: 0o600 });
  };

  let held = read();
  let waiting = false;

  return {
    email: () => held?.user.email ?? null,
    token: async () => (held && held.expires_at > Date.now() / MS_PER_SECOND ? held.access_token : null),
    waiting: () => waiting,
    cancel: () => signing?.abort(),
    start: async (changed: () => void, provider?: SignInProvider): Promise<boolean> => {
      signing?.abort();
      const mine = (signing = new AbortController());
      waiting = true;
      changed();
      const outcome = await signIn({ client: SignInClient.Desktop, openBrowser: (url) => shell.openExternal(url), signal: mine.signal, provider });
      if (signing === mine) {
        waiting = false;
      }
      if (outcome.end !== SignInEnd.Done) {
        return false;
      }
      held = outcome.account;
      write(held);
      return true;
    },
    clear: () => {
      signing?.abort();
      held = null;
      rmSync(path, { force: true });
    }
  };
}
