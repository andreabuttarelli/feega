import { homedir } from 'node:os';
import { Browser, Problem } from '../messages';
import { defaultBrowser } from './chrome-session/default-browser';
import { keychainPassword } from './chrome-session/keychain';
import { readSignIn, type KeyCache, type Password, type SignIn } from './chrome-session/read';
import { setOauthCookies, setOauthReady, type CarriedCookie } from './oauth-return';

export const OAUTH_READY_LINE = 'feega: back to the editor';

type Read = (ask: { home: string; browser: Browser; hostname: string; password: Password; keys?: KeyCache }) => Promise<SignIn>;

type Install = {
  home?: string;
  password?: Password;
  browser?: () => Promise<Browser | null>;
  read?: Read;
  ready?: () => void;
};

export function installOauthCookies({ home = homedir(), password = keychainPassword, browser = () => defaultBrowser(home), read = readSignIn, ready = () => undefined }: Install = {}) {
  const keys = new Map<string, string>();
  const cache: KeyCache = { get: async (service) => keys.get(service) ?? null, set: async (service, key) => void keys.set(service, key), drop: async (service) => void keys.delete(service) };
  let chosen: Browser | null | undefined;
  let stopped = false;

  setOauthCookies(async (hostname): Promise<CarriedCookie[] | null> => {
    if (stopped) {
      return null;
    }
    if (chosen === undefined) {
      chosen = await browser();
    }
    if (!chosen) {
      return null;
    }
    const found = await read({ home, browser: chosen, hostname, password, keys: cache });
    if ('problem' in found) {
      if (found.problem === Problem.KeychainRefused || found.problem === Problem.FullDiskAccess) {
        stopped = true;
      }
      return null;
    }

    return found.cookies;
  });
  setOauthReady(ready);
}
