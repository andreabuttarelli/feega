import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installedBrowser, pageRenderer, realRender } from './render-page';
import { Viewport } from '../../../packages/share-protocol/src/ask';

const homes: string[] = [];

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(homes.splice(0).map((home) => rm(home, { recursive: true, force: true })));
});

async function homeWith(cache: string): Promise<{ home: string; binary: string }> {
  const home = await mkdtemp(join(tmpdir(), 'feega-home-'));
  const binary = join(home, cache, 'ms-playwright', 'chromium_headless_shell-1', 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
  homes.push(home);
  await mkdir(dirname(binary), { recursive: true });
  await writeFile(binary, '');

  return { home, binary };
}

describe('rendering a page to a picture', () => {
  it.each(['.cache', 'Library/Caches'])('finds the browser Playwright keeps in %s', async (cache) => {
    const { home, binary } = await homeWith(cache);

    expect(await installedBrowser({}, home)).toBe(binary);
  });

  it('falls back to the Chrome of the computer', async () => {
    const { home } = await homeWith('.cache');
    const apps = await mkdtemp(join(tmpdir(), 'feega-apps-'));
    const chrome = join(apps, 'Google Chrome');
    homes.push(apps);
    await writeFile(chrome, '');

    expect(await installedBrowser({}, apps, [join(apps, 'missing'), chrome])).toBe(chrome);
  });

  it('says only that it could not look when there is no browser', async () => {
    const render = pageRenderer({ appUrl: () => 'http://localhost:1', browser: async () => null, run: async () => ({ code: 0, err: '' }), read: async () => Buffer.from(''), scratch: () => 'x' });

    const out = await render('/', Viewport.Desktop);

    expect(out).toEqual({ error: expect.stringContaining('I could not check how it looks') });
    expect(JSON.stringify(out)).not.toMatch(/FEEGA_|headless|playwright/i);
  });

  it('never opens the profile of the person', async () => {
    const ran: string[][] = [];
    const render = pageRenderer({ appUrl: () => 'http://localhost:1', browser: async () => 'chrome', run: async (_binary, args) => (ran.push(args), { code: 0, err: '' }), read: async () => Buffer.from('png'), scratch: () => join(tmpdir(), 'shot.png') });

    await render('/', Viewport.Desktop);

    expect(ran[0]!.some((flag) => flag.startsWith('--user-data-dir=' + tmpdir()))).toBe(true);
    expect(ran[0]).toContain('--use-mock-keychain');
  });

  it('gives two pictures taken in the same millisecond their own files', () => {
    vi.useFakeTimers();
    const { scratch } = realRender(() => null);

    expect(scratch()).not.toBe(scratch());
  });
});
