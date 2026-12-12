import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Browser } from '../../messages';
import { browserIcons } from './browser-icons';
import { FALLBACK_SVG } from './browser-fallbacks';
import { runTool, type Exec } from './keychain';

const PNG_BYTES = Buffer.from('fake-png-bytes');
const dataUrlOf = (bytes: Buffer, type: string) => `data:${type};base64,${bytes.toString('base64')}`;

function appDir(iconFile = 'app') {
  const dir = mkdtempSync(join(tmpdir(), 'apps-'));
  mkdirSync(join(dir, 'Google Chrome.app/Contents/Resources'), { recursive: true });
  writeFileSync(join(dir, 'Google Chrome.app/Contents/Info.plist'), 'plist');
  writeFileSync(join(dir, 'Google Chrome.app/Contents/Resources/app.icns'), 'icns');

  return { dir, iconFile };
}

function stub(iconFile: string, fail = false) {
  const calls: Array<[string, string[]]> = [];
  const run: Exec = async (file, args) => {
    calls.push([file, args]);
    if (file === 'plutil') {
      return JSON.stringify({ CFBundleIconFile: iconFile });
    }
    if (fail) {
      throw new Error('sips failed');
    }
    writeFileSync(args[args.indexOf('--out') + 1], PNG_BYTES);

    return '';
  };

  return { run, calls };
}

const cache = () => mkdtempSync(join(tmpdir(), 'icon-cache-'));

describe('browserIcons', () => {
  it('converts the icns of the installed app to a 64px png and sends it as a data url', async () => {
    const { dir } = appDir();
    const cacheDir = cache();
    const { run, calls } = stub('app');

    const icons = await browserIcons([Browser.Chrome], { appDirs: [dir], cacheDir, run });

    expect(icons[Browser.Chrome]).toBe(dataUrlOf(PNG_BYTES, 'image/png'));
    expect(calls).toEqual([
      ['plutil', ['-convert', 'json', '-o', '-', join(dir, 'Google Chrome.app/Contents/Info.plist')]],
      ['sips', ['-s', 'format', 'png', '--resampleWidth', '64', join(dir, 'Google Chrome.app/Contents/Resources/app.icns'), '--out', join(cacheDir, 'chrome.png')]]
    ]);
  });

  it('keeps an icon file name that already ends in .icns', async () => {
    const { dir } = appDir();
    const { run, calls } = stub('app.icns');

    await browserIcons([Browser.Chrome], { appDirs: [dir], cacheDir: cache(), run });

    expect(calls[1][1]).toContain(join(dir, 'Google Chrome.app/Contents/Resources/app.icns'));
  });

  it('reuses the cached png and runs nothing', async () => {
    const { dir } = appDir();
    const cacheDir = cache();
    await browserIcons([Browser.Chrome], { appDirs: [dir], cacheDir, run: stub('app').run });
    const second = stub('app');

    const icons = await browserIcons([Browser.Chrome], { appDirs: [dir], cacheDir, run: second.run });

    expect(icons[Browser.Chrome]).toBe(dataUrlOf(PNG_BYTES, 'image/png'));
    expect(second.calls).toEqual([]);
  });

  it('falls back to the bundled colour svg when the conversion fails', async () => {
    const { dir } = appDir();

    const icons = await browserIcons([Browser.Chrome], { appDirs: [dir], cacheDir: cache(), run: stub('app', true).run });

    expect(icons[Browser.Chrome]).toBe(dataUrlOf(Buffer.from(FALLBACK_SVG.chrome), 'image/svg+xml'));
  });

  it('falls back when the cache directory cannot be created', async () => {
    const { dir } = appDir();
    const blocker = join(cache(), 'file');
    writeFileSync(blocker, 'x');

    const icons = await browserIcons([Browser.Chrome], { appDirs: [dir], cacheDir: join(blocker, 'sub'), run: stub('app').run });

    expect(icons[Browser.Chrome]).toBe(dataUrlOf(Buffer.from(FALLBACK_SVG.chrome), 'image/svg+xml'));
  });

  it('falls back when the app is not found', async () => {
    const icons = await browserIcons([Browser.Firefox], { appDirs: [mkdtempSync(join(tmpdir(), 'none-'))], cacheDir: cache(), run: stub('app').run });

    expect(icons[Browser.Firefox]).toContain('data:image/svg+xml;base64,');
  });

  it('falls back when the icns the plist names is missing', async () => {
    const { dir } = appDir();

    const icons = await browserIcons([Browser.Chrome], { appDirs: [dir], cacheDir: cache(), run: stub('Missing').run });

    expect(icons[Browser.Chrome]).toBe(dataUrlOf(Buffer.from(FALLBACK_SVG.chrome), 'image/svg+xml'));
  });

  it('bundles a coloured fallback for every browser of the table', () => {
    (Object.values(Browser) as Browser[]).forEach((browser) => {
      expect(FALLBACK_SVG[browser], browser).toMatch(/^<svg [^>]*><path fill="#[0-9A-F]{6}" d="[^"]+"\/><\/svg>$/);
    });
  });
});

function pngOf(size: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => [...Array(8)].reduce((c) => (c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1), n));
  const crc = (buf: Buffer) => (buf.reduce((c, byte) => crcTable[(c ^ byte) & 0xff] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(body));

    return Buffer.concat([head, body, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, 0x80)]);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));

  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}

describe.runIf(process.platform === 'darwin')('browserIcons with the real plutil and sips', () => {
  it('turns a fake icns made by sips into a png data url', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apps-'));
    const resources = join(dir, 'Google Chrome.app/Contents/Resources');
    mkdirSync(resources, { recursive: true });
    writeFileSync(join(dir, 'Google Chrome.app/Contents/Info.plist'), '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIconFile</key><string>fake</string></dict></plist>');
    const source = join(dir, 'source.png');
    writeFileSync(source, pngOf(128));
    await runTool('sips', ['-s', 'format', 'icns', source, '--out', join(resources, 'fake.icns')]);

    const icons = await browserIcons([Browser.Chrome], { appDirs: [dir], cacheDir: cache(), run: runTool });

    const url = icons[Browser.Chrome]!;
    expect(url.startsWith('data:image/png;base64,')).toBe(true);
    expect(Buffer.from(url.split(',')[1], 'base64').subarray(1, 4).toString()).toBe('PNG');
  });
});
