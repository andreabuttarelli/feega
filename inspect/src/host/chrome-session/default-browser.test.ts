import { describe, expect, it } from 'vitest';
import { Browser } from '../../messages';
import { defaultBrowser, defaultBrowserOf } from './default-browser';
import type { Exec } from './keychain';

const plist = (handlers: object[]) => JSON.stringify({ LSHandlers: handlers });

describe('defaultBrowserOf', () => {
  it('reads the handler of the http scheme', () => {
    expect(defaultBrowserOf(plist([{ LSHandlerContentType: 'public.html', LSHandlerRoleAll: 'com.apple.safari' }, { LSHandlerURLScheme: 'http', LSHandlerRoleAll: 'org.mozilla.firefox' }]))).toBe(Browser.Firefox);
  });

  it('answers null for a browser it does not know, or no handler', () => {
    expect(defaultBrowserOf(plist([{ LSHandlerURLScheme: 'http', LSHandlerRoleAll: 'com.example.other' }]))).toBeNull();
    expect(defaultBrowserOf(plist([]))).toBeNull();
    expect(defaultBrowserOf('not json')).toBeNull();
  });
});

describe('defaultBrowser', () => {
  it('asks plutil for the LaunchServices file of the home folder', async () => {
    const calls: Array<[string, string[]]> = [];
    const exec: Exec = async (file, args) => (calls.push([file, args]), plist([{ LSHandlerURLScheme: 'http', LSHandlerRoleAll: 'com.google.chrome' }]));

    expect(await defaultBrowser('/Users/x', exec)).toBe(Browser.Chrome);
    expect(calls).toEqual([['plutil', ['-convert', 'json', '-o', '-', '/Users/x/Library/Preferences/com.apple.LaunchServices/com.apple.launchservices.secure.plist']]]);
  });

  it('answers null when plutil fails', async () => {
    expect(await defaultBrowser('/Users/x', async () => Promise.reject(new Error('no')))).toBeNull();
  });
});
