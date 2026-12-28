import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installedBrowser, realRender } from './render-page';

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

  it('gives two pictures taken in the same millisecond their own files', () => {
    vi.useFakeTimers();
    const { scratch } = realRender(() => null);

    expect(scratch()).not.toBe(scratch());
  });
});
