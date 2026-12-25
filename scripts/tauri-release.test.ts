import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tauriManifest } from './tauri-manifest.mjs';

const electron = createRequire(import.meta.url)('../desktop/electron-builder.config.cjs');

describe('the Tauri app replaces the Electron app', () => {
  it('keeps the identity installed apps accept updates for', async () => {
    const release = JSON.parse(await readFile(new URL('../experiments/tauri/tauri.release.conf.json', import.meta.url), 'utf8'));

    expect([release.identifier, release.productName, release.mainBinaryName]).toEqual([electron.appId, electron.productName, electron.productName]);
  });
});

describe('the update manifest', () => {
  let dir = '';

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'feega-manifest-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const archive = async (arch: string, signature: string) => {
    await writeFile(join(dir, `Feega-mac-${arch}.app.tar.gz`), 'app');
    await writeFile(join(dir, `Feega-mac-${arch}.app.tar.gz.sig`), signature);
  };

  it('lists each signed build under the target the updater asks for', async () => {
    await archive('arm64', 'arm-signature\n');
    await archive('x64', 'intel-signature');

    const manifest = await tauriManifest({ dir, version: '1.2.3', base: 'https://example.com/get/' });

    expect(manifest).toEqual({
      version: '1.2.3',
      platforms: {
        'darwin-aarch64': { signature: 'arm-signature', url: 'https://example.com/get/Feega-mac-arm64.app.tar.gz' },
        'darwin-x86_64': { signature: 'intel-signature', url: 'https://example.com/get/Feega-mac-x64.app.tar.gz' }
      }
    });
  });

  it('refuses to describe an update nobody signed', async () => {
    await writeFile(join(dir, 'Feega-mac-arm64.app.tar.gz'), 'app');

    await expect(tauriManifest({ dir, version: '1.2.3', base: 'https://example.com/get/' })).rejects.toThrow('no signed update');
  });
});
