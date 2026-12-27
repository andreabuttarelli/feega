import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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

describe('a release build', () => {
  it('can update itself on every system', async () => {
    for (const file of ['tauri.release.conf.json', 'tauri.release.windows.conf.json', 'tauri.release.linux.conf.json']) {
      const config = JSON.parse(await readFile(new URL(`../experiments/tauri/${file}`, import.meta.url), 'utf8'));

      expect(config.build?.features, file).toContain('updater');
    }
  });
});

describe('the feega:// scheme', () => {
  const tauri = (file: string) => readFile(new URL(`../experiments/tauri/${file}`, import.meta.url), 'utf8');
  const schemesOf = (plist: string) => [...(plist.match(/<key>CFBundleURLSchemes<\/key>\s*<array>(.*?)<\/array>/s)?.[1] ?? '').matchAll(/<string>(.*?)<\/string>/g)].map((found) => found[1]);

  it('is declared by the release build, as Electron declares it', async () => {
    const release = JSON.parse(await tauri('tauri.release.conf.json'));

    expect(schemesOf(await tauri(release.bundle.macOS.infoPlist ?? 'Info.plist'))).toEqual(electron.protocols.flatMap((one: { schemes: string[] }) => one.schemes));
  });

  it('is left to the installed app by every other build', async () => {
    expect(await tauri('Info.plist')).not.toContain('CFBundleURLTypes');
    expect(await tauri('tauri.conf.json')).not.toContain('infoPlist');
  });
});

describe('the feed installed Electron apps read', () => {
  it('lists the Tauri build only where the guard looks for it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'feega-bridge-'));
    const current = { version: '0.4.0', files: { arm64: { url: 'https://example.com/electron.zip', sha512: 'abc' } } };
    await writeFile(join(dir, 'current.json'), JSON.stringify(current));
    await writeFile(join(dir, 'latest-mac-arm64.json'), JSON.stringify({ version: '0.5.0', arch: 'arm64', url: 'https://example.com/tauri.zip', sha512: 'def' }));

    execFileSync(process.execPath, ['desktop/scripts/mac-manifest.cjs', 'bridge', dir, join(dir, 'current.json')]);

    const feed = JSON.parse(await readFile(join(dir, 'latest-mac.json'), 'utf8'));
    expect(feed).toEqual({ ...current, next: { minimumSystemVersion: '13.0', version: '0.5.0', files: { arm64: { url: 'https://example.com/tauri.zip', sha512: 'def' } } } });
    await rm(dir, { recursive: true, force: true });
  });

  it('keeps the last Electron download where the Tauri build cannot replace it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'feega-bridge-'));
    const downloads = 'https://github.com/andreabuttarelli/feega/releases/download';
    const current = { version: '0.4.0', files: { arm64: { url: `${downloads}/desktop-latest/Feega-mac-arm64.zip`, sha512: 'abc' } } };
    await writeFile(join(dir, 'current.json'), JSON.stringify(current));
    await writeFile(join(dir, 'latest-mac-arm64.json'), JSON.stringify({ version: '0.5.0', arch: 'arm64', url: `${downloads}/desktop-latest/Feega-mac-arm64.zip`, sha512: 'def' }));

    execFileSync(process.execPath, ['desktop/scripts/mac-manifest.cjs', 'bridge', dir, join(dir, 'current.json')]);

    const feed = JSON.parse(await readFile(join(dir, 'latest-mac.json'), 'utf8'));
    expect(feed.files.arm64).toEqual({ url: `${downloads}/desktop-v0.4.0/Feega-mac-arm64.zip`, sha512: 'abc' });
    expect(feed.next.files.arm64.url).toBe(`${downloads}/desktop-latest/Feega-mac-arm64.zip`);
    await rm(dir, { recursive: true, force: true });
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

  it('lists the Windows installer and both Linux packages beside the Macs', async () => {
    for (const name of ['Feega-mac-arm64.app.tar.gz', 'Feega-win-x64.exe', 'Feega-linux-x64.AppImage', 'Feega-linux-x64.deb']) {
      await writeFile(join(dir, name), 'app');
      await writeFile(join(dir, `${name}.sig`), `${name} signature`);
    }

    const manifest = await tauriManifest({ dir, version: '1.2.3', base: 'https://example.com/get/' });
    const listed = Object.entries(manifest.platforms).map(([target, one]) => [target, (one as { url: string }).url.replace('https://example.com/get/', '')]);

    expect(Object.fromEntries(listed)).toEqual({
      'darwin-aarch64': 'Feega-mac-arm64.app.tar.gz',
      'windows-x86_64': 'Feega-win-x64.exe',
      'linux-x86_64': 'Feega-linux-x64.AppImage',
      'linux-x86_64-deb': 'Feega-linux-x64.deb'
    });
  });

  it('refuses to describe an update nobody signed', async () => {
    await writeFile(join(dir, 'Feega-mac-arm64.app.tar.gz'), 'app');

    await expect(tauriManifest({ dir, version: '1.2.3', base: 'https://example.com/get/' })).rejects.toThrow('no signed update');
  });
});

describe('the Tauri build on Windows', () => {
  it('stamps the version in bash, since PowerShell cannot strip the tag prefix', () => {
    const windows = readFileSync(new URL('../.github/workflows/tauri-build.yml', import.meta.url), 'utf8').split('\n  build-windows:\n')[1].split('\n  build-linux:\n')[0];
    const step = windows.split('- name: Version\n')[1].split('\n      - ')[0];

    expect(step).toMatch(/^ +shell: bash$/m);
  });
});
