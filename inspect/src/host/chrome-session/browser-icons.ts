import { access, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Browser } from '../../messages';
import { BROWSERS } from './browsers';
import { FALLBACK_SVG } from './browser-fallbacks';
import type { Exec } from './keychain';

export type Icons = Partial<Record<Browser, string>>;

export type IconDeps = { appDirs: string[]; cacheDir: string; run: Exec };

const ICON_WIDTH = '64';
const ICNS = '.icns';

const dataUrl = (bytes: Buffer, type: string) => `data:${type};base64,${bytes.toString('base64')}`;

const exists = (path: string) => access(path).then(() => true, () => false);

async function appPath(browser: Browser, dirs: string[]): Promise<string | null> {
  for (const dir of dirs) {
    const candidate = join(dir, `${BROWSERS[browser].app}.app`);
    if (await exists(candidate)) {
      return candidate;
    }
  }

  return null;
}

async function converted(browser: Browser, app: string, { cacheDir, run }: IconDeps): Promise<Buffer | null> {
  const plist = await run('plutil', ['-convert', 'json', '-o', '-', join(app, 'Contents/Info.plist')]);
  const named = (JSON.parse(plist) as { CFBundleIconFile?: string }).CFBundleIconFile;
  if (!named) {
    return null;
  }
  const icns = join(app, 'Contents/Resources', named.endsWith(ICNS) ? named : `${named}${ICNS}`);
  if (!(await exists(icns))) {
    return null;
  }
  const out = join(cacheDir, `${browser}.png`);
  await mkdir(cacheDir, { recursive: true });
  await run('sips', ['-s', 'format', 'png', '--resampleWidth', ICON_WIDTH, icns, '--out', out]);

  return readFile(out);
}

async function iconOf(browser: Browser, deps: IconDeps): Promise<string> {
  const cached = join(deps.cacheDir, `${browser}.png`);
  if (await exists(cached)) {
    return dataUrl(await readFile(cached), 'image/png');
  }
  try {
    const app = await appPath(browser, deps.appDirs);
    const png = app ? await converted(browser, app, deps) : null;
    if (png) {
      return dataUrl(png, 'image/png');
    }
  } catch {
    return dataUrl(Buffer.from(FALLBACK_SVG[browser]), 'image/svg+xml');
  }

  return dataUrl(Buffer.from(FALLBACK_SVG[browser]), 'image/svg+xml');
}

export async function browserIcons(browsers: Browser[], deps: IconDeps): Promise<Icons> {
  const entries = await Promise.all(browsers.map(async (browser) => [browser, await iconOf(browser, deps)] as const));

  return Object.fromEntries(entries);
}
