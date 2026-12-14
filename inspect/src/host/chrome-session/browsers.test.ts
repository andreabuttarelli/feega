import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Browser } from '../../messages';
import { cookieFile } from './browsers';

const homes: string[] = [];

afterEach(() => homes.splice(0).forEach((home) => rmSync(home, { recursive: true, force: true })));

function chromeHome(profiles: string[], lastUsed?: string): string {
  const home = mkdtempSync(join(tmpdir(), 'chrome-home-'));
  homes.push(home);
  const root = join(home, 'Library/Application Support/Google/Chrome');
  for (const profile of profiles) {
    mkdirSync(join(root, profile), { recursive: true });
    writeFileSync(join(root, profile, 'Cookies'), '');
  }
  if (lastUsed) {
    writeFileSync(join(root, 'Local State'), JSON.stringify({ profile: { last_used: lastUsed } }));
  }

  return home;
}

describe('cookieFile', () => {
  it('reads the profile the user last used, not always Default', async () => {
    const home = chromeHome(['Default', 'Profile 2'], 'Profile 2');

    expect(await cookieFile(home, Browser.Chrome)).toBe(join(home, 'Library/Application Support/Google/Chrome/Profile 2/Cookies'));
  });

  it('falls back to Default when Chrome names no last profile', async () => {
    const home = chromeHome(['Default']);

    expect(await cookieFile(home, Browser.Chrome)).toBe(join(home, 'Library/Application Support/Google/Chrome/Default/Cookies'));
  });
});
