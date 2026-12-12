import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { binaryCookies } from '../../../test/fixtures/chrome-cookies/safari';
import { cookiesDb, FIXTURE_PASSWORD } from '../../../test/fixtures/chrome-cookies/make';
import { Browser, installedBrowsers } from './browsers';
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

function apps(): string {
  const dir = mkdtempSync(join(tmpdir(), 'apps-'));
  mkdirSync(join(dir, 'Safari.app'));

  return dir;
}

const SAFARI_FILE = 'Containers/com.apple.Safari/Data/Library/Cookies/Cookies.binarycookies';

const rows = [{ host: 'localhost', name: 'sid', value: 'abc' }, { host: 'example.com', name: 'bank', value: 'secret' }];

describe('installedBrowsers', () => {
  it('lists the browsers that have a cookie file', async () => {
    const db = await cookiesDb(rows);
    const home = await homeWith({ 'Google/Chrome/Default/Network/Cookies': db, 'Arc/User Data/Default/Cookies': db, 'BraveSoftware/Brave-Browser/Local State': db });

    expect(await installedBrowsers(home, apps())).toEqual([Browser.Chrome, Browser.Safari, Browser.Arc]);
  });

  it('leaves Safari out when its app is missing', async () => {
    expect(await installedBrowsers(await homeWith({}), mkdtempSync(join(tmpdir(), 'apps-')))).toEqual([]);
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
    [Browser.Arc, 'Arc/User Data', 'Arc Safe Storage']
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
});
