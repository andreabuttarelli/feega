import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { firefoxFiles } from '../../../test/fixtures/chrome-cookies/firefox';
import { binaryCookies } from '../../../test/fixtures/chrome-cookies/safari';
import { cookiesDb, FIXTURE_PASSWORD } from '../../../test/fixtures/chrome-cookies/make';
import { Browser, installedBrowsers } from './browsers';
import { keyFromPassword } from './cookies';
import type { KeyCache } from './read';
import { Problem, readSignIn } from './read';

async function homeWith(files: Partial<Record<string, Uint8Array>>) {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  Object.entries(files).forEach(([path, bytes]) => {
    const file = join(home, 'Library/Application Support', path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes!);
  });

  return home;
}

function appsWith(...names: string[]): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'apps-'));
  names.forEach((name) => mkdirSync(join(dir, `${name}.app`)));

  return [dir];
}

const SAFARI_FILE = 'Containers/com.apple.Safari/Data/Library/Cookies/Cookies.binarycookies';

const rows = [{ host: 'localhost', name: 'sid', value: 'abc' }, { host: 'example.com', name: 'bank', value: 'secret' }];

describe('installedBrowsers', () => {
  it('lists a browser only when its app and its cookie store both exist', async () => {
    const db = await cookiesDb(rows);
    const home = await homeWith({ 'Google/Chrome/Default/Network/Cookies': db, 'Arc/User Data/Default/Cookies': db, 'BraveSoftware/Brave-Browser/Local State': db, 'Microsoft Edge/Default/Cookies': db });

    expect(await installedBrowsers(home, appsWith('Google Chrome', 'Safari', 'Arc', 'Brave Browser'))).toEqual([Browser.Chrome, Browser.Safari, Browser.Arc]);
  });

  it('looks in the Applications folder of the user too', async () => {
    const home = await homeWith({ 'Vivaldi/Default/Cookies': await cookiesDb(rows) });
    mkdirSync(join(home, 'Applications/Vivaldi.app'), { recursive: true });

    expect(await installedBrowsers(home, [join(home, 'Applications')])).toEqual([Browser.Vivaldi]);
  });

  it('leaves Safari out when its app is missing', async () => {
    expect(await installedBrowsers(await homeWith({}), appsWith())).toEqual([]);
  });

  it('lists Firefox once its default profile has a cookie file', async () => {
    const home = await homeWith({ 'Firefox/profiles.ini': Buffer.from('[Profile0]\nIsRelative=1\nPath=Profiles/a.default\nDefault=1\n'), 'Firefox/Profiles/a.default/cookies.sqlite': firefoxFiles([]).db });

    expect(await installedBrowsers(home, appsWith('Firefox'))).toEqual([Browser.Firefox]);
    expect(await installedBrowsers(await homeWith({}), appsWith('Firefox'))).toEqual([]);
  });
});

describe('readSignIn', () => {
  it('asks the Keychain for the service of the chosen browser', async () => {
    const home = await homeWith({ 'BraveSoftware/Brave-Browser/Default/Cookies': await cookiesDb(rows) });
    const asked: string[] = [];

    await readSignIn({ home, browser: Browser.Brave, hostname: 'localhost', password: async (service) => (asked.push(service), FIXTURE_PASSWORD) });

    expect(asked).toEqual(['Brave Safe Storage']);
  });

  it.each([
    [Browser.Chrome, 'Google/Chrome', 'Chrome Safe Storage'],
    [Browser.Edge, 'Microsoft Edge', 'Microsoft Edge Safe Storage'],
    [Browser.Arc, 'Arc/User Data', 'Arc Safe Storage'],
    [Browser.Vivaldi, 'Vivaldi', 'Vivaldi Safe Storage'],
    [Browser.Chromium, 'Chromium', 'Chromium Safe Storage']
  ])('reads %s from its own profile folder', async (browser, folder, service) => {
    const home = await homeWith({ [`${folder}/Default/Network/Cookies`]: await cookiesDb(rows) });
    const asked: string[] = [];

    const found = await readSignIn({ home, browser, hostname: 'localhost', password: async (s) => (asked.push(s), FIXTURE_PASSWORD) });

    expect(found).toEqual({ cookies: [{ name: 'sid', value: 'abc', path: '/' }] });
    expect(asked).toEqual([service]);
  });

  it('prefers Default/Network/Cookies over the old Default/Cookies', async () => {
    const newer = await cookiesDb([{ host: 'localhost', name: 'new', value: '1' }]);
    const older = await cookiesDb([{ host: 'localhost', name: 'old', value: '1' }]);
    const home = await homeWith({ 'Google/Chrome/Default/Network/Cookies': newer, 'Google/Chrome/Default/Cookies': older });

    const found = await readSignIn({ home, browser: Browser.Chrome, hostname: 'localhost', password: async () => FIXTURE_PASSWORD });

    expect(found).toEqual({ cookies: [{ name: 'new', value: '1', path: '/' }] });
  });

  it('reports a browser without a cookie file', async () => {
    const home = await homeWith({});

    expect(await readSignIn({ home, browser: Browser.Chrome, hostname: 'localhost', password: async () => FIXTURE_PASSWORD })).toEqual({ problem: Problem.NoCookies });
  });

  it('reports a refused Keychain prompt and never reads the file', async () => {
    const home = await homeWith({ 'Google/Chrome/Default/Cookies': await cookiesDb(rows) });

    expect(await readSignIn({ home, browser: Browser.Chrome, hostname: 'localhost', password: async () => null })).toEqual({ problem: Problem.KeychainRefused });
  });

  it('reports a host without any cookie', async () => {
    const home = await homeWith({ 'Google/Chrome/Default/Cookies': await cookiesDb(rows) });

    expect(await readSignIn({ home, browser: Browser.Chrome, hostname: 'localhost:9', password: async () => FIXTURE_PASSWORD })).toEqual({ problem: Problem.NoneForApp });
  });

  it('reads Safari without asking the Keychain', async () => {
    const home = await homeWith({ [`../${SAFARI_FILE}`]: binaryCookies([[{ host: 'localhost', name: 'sid', value: 'abc' }, { host: 'example.com', name: 'bank', value: 'secret' }]]) });
    const asked: string[] = [];

    const found = await readSignIn({ home, browser: Browser.Safari, hostname: 'localhost', password: async (s) => (asked.push(s), 'x') });

    expect(found).toEqual({ cookies: [{ name: 'sid', value: 'abc', path: '/' }] });
    expect(asked).toEqual([]);
  });

  it('asks for Full Disk Access when macOS refuses Safari the file', async () => {
    const home = await homeWith({ [`../${SAFARI_FILE}`]: binaryCookies([[{ host: 'localhost', name: 'sid', value: 'abc' }]]) });
    chmodSync(join(home, 'Library', SAFARI_FILE), 0o000);

    expect(await readSignIn({ home, browser: Browser.Safari, hostname: 'localhost', password: async () => 'x' })).toEqual({ problem: Problem.FullDiskAccess });
  });

  it('reports a Safari file that is not there', async () => {
    expect(await readSignIn({ home: await homeWith({}), browser: Browser.Safari, hostname: 'localhost', password: async () => 'x' })).toEqual({ problem: Problem.NoCookies });
  });

  it('reads Opera from the root of its folder, not from Default', async () => {
    const home = await homeWith({ 'com.operasoftware.Opera/Cookies': await cookiesDb(rows) });
    const asked: string[] = [];

    const found = await readSignIn({ home, browser: Browser.Opera, hostname: 'localhost', password: async (s) => (asked.push(s), FIXTURE_PASSWORD) });

    expect(found).toEqual({ cookies: [{ name: 'sid', value: 'abc', path: '/' }] });
    expect(asked).toEqual(['Opera Safe Storage']);
  });

  it('reads Firefox from the default profile without the Keychain, wal included', async () => {
    const { db, wal } = firefoxFiles([{ host: 'localhost', name: 'sid', value: 'abc' }, { host: 'example.com', name: 'bank', value: 'x' }], { wal: true });
    const home = await homeWith({ 'Firefox/profiles.ini': Buffer.from('[Install1]\nDefault=Profiles/a.default-release\n'), 'Firefox/Profiles/a.default-release/cookies.sqlite': db, 'Firefox/Profiles/a.default-release/cookies.sqlite-wal': wal! });
    const asked: string[] = [];

    const found = await readSignIn({ home, browser: Browser.Firefox, hostname: 'localhost', password: async (s) => (asked.push(s), 'x') });

    expect(found).toEqual({ cookies: [{ name: 'sid', value: 'abc', path: '/' }] });
    expect(asked).toEqual([]);
  });

  it('reports Firefox without a profile', async () => {
    expect(await readSignIn({ home: await homeWith({}), browser: Browser.Firefox, hostname: 'localhost', password: async () => 'x' })).toEqual({ problem: Problem.NoCookies });
  });
});

function memoryKeys(initial: Record<string, string> = {}) {
  const held = new Map(Object.entries(initial));
  const log: string[] = [];
  const keys: KeyCache = {
    get: async (service) => held.get(service) ?? null,
    set: async (service, key) => void (held.set(service, key), log.push(`set ${service}`)),
    drop: async (service) => void (held.delete(service), log.push(`drop ${service}`))
  };

  return { keys, held, log };
}

const hexOf = (password: string) => keyFromPassword(password).toString('hex');

describe('readSignIn with a cached key', () => {
  const SERVICE = 'Chrome Safe Storage';

  async function chromeHome() {
    return homeWith({ 'Google/Chrome/Default/Cookies': await cookiesDb(rows) });
  }

  it('stores the derived key after the first read, never the password', async () => {
    const { keys, held } = memoryKeys();

    await readSignIn({ home: await chromeHome(), browser: Browser.Chrome, hostname: 'localhost', password: async () => FIXTURE_PASSWORD, keys });

    expect(held.get(SERVICE)).toBe(hexOf(FIXTURE_PASSWORD));
    expect([...held.values()]).not.toContain(FIXTURE_PASSWORD);
  });

  it('uses the cached key and skips the Keychain', async () => {
    const { keys } = memoryKeys({ [SERVICE]: hexOf(FIXTURE_PASSWORD) });
    const asked: string[] = [];

    const found = await readSignIn({ home: await chromeHome(), browser: Browser.Chrome, hostname: 'localhost', password: async (s) => (asked.push(s), FIXTURE_PASSWORD), keys });

    expect(found).toEqual({ cookies: [{ name: 'sid', value: 'abc', path: '/' }] });
    expect(asked).toEqual([]);
  });

  it('drops a stale key, asks the Keychain again and caches the new key', async () => {
    const { keys, held, log } = memoryKeys({ [SERVICE]: hexOf('the old password') });
    const asked: string[] = [];

    const found = await readSignIn({ home: await chromeHome(), browser: Browser.Chrome, hostname: 'localhost', password: async (s) => (asked.push(s), FIXTURE_PASSWORD), keys });

    expect(found).toEqual({ cookies: [{ name: 'sid', value: 'abc', path: '/' }] });
    expect(asked).toEqual([SERVICE]);
    expect(log).toEqual([`drop ${SERVICE}`, `set ${SERVICE}`]);
    expect(held.get(SERVICE)).toBe(hexOf(FIXTURE_PASSWORD));
  });

  it('keeps a good key when the browser simply has no cookie for the host', async () => {
    const { keys, held } = memoryKeys({ [SERVICE]: hexOf(FIXTURE_PASSWORD) });

    const found = await readSignIn({ home: await chromeHome(), browser: Browser.Chrome, hostname: 'nowhere.test', password: async () => null, keys });

    expect(found).toEqual({ problem: Problem.NoneForApp });
    expect(held.get(SERVICE)).toBe(hexOf(FIXTURE_PASSWORD));
  });

  it('stores nothing when the Keychain is refused', async () => {
    const { keys, held } = memoryKeys();

    await readSignIn({ home: await chromeHome(), browser: Browser.Chrome, hostname: 'localhost', password: async () => null, keys });

    expect(held.size).toBe(0);
  });
});
