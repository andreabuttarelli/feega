import { afterEach, describe, expect, it } from 'vitest';
import { Browser, Problem } from '../messages';
import { installOauthCookies } from './oauth-cookies';
import { readOauthCookies, setOauthCookies, setOauthReady } from './oauth-return';

afterEach(() => {
  setOauthCookies(async () => null);
  setOauthReady(() => undefined);
});

describe('installOauthCookies', () => {
  it('returns the browser session and stops asking after the keychain is refused', async () => {
    const reads: string[] = [];
    installOauthCookies({
      browser: async () => Browser.Chrome,
      read: async (ask) => {
        reads.push(ask.hostname);
        return reads.length === 1 ? { cookies: [{ name: 'sid', value: 'ok', path: '/' }] } : { problem: Problem.KeychainRefused };
      }
    });

    expect(await readOauthCookies('127.0.0.1')).toEqual([{ name: 'sid', value: 'ok', path: '/' }]);
    expect(await readOauthCookies('127.0.0.1')).toBeNull();
    expect(await readOauthCookies('127.0.0.1')).toBeNull();
    expect(reads).toEqual(['127.0.0.1', '127.0.0.1']);
  });
});
