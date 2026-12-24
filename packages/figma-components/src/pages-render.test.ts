import { userInfo } from 'node:os';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type BrowserContext } from 'playwright';
import sharp from 'sharp';
import { compile } from 'svelte/compiler';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EmittedFile } from './emit-shared';
import { Styling } from './emit-style';
import type { FigmaFile, FigmaNode, FigmaTextStyle } from './figma-file';
import { referenceHtml } from './fixtures-reference';
import { SCREEN_IMAGES, studioScreens } from './fixtures-screens';
import type { Measured, TextMeasure } from './fixtures-layout';
import { Framework, planImport } from './import-plan';
import { planBoard } from './board-plan';
import { Routing } from './page-files';
import { ScreenMode, figmaScreens } from './page-plan';
import { WidthClass, screensOf } from './screens';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRATCH = join(HERE, '..', '.render-pages');
const SHOTS = process.env.FIGMA_SHOTS_DIR;
const TIMEOUT_MS = 120_000;
const CHANNEL_TOLERANCE = 24;
const MAX_DIFFERING_SHARE = 0.01;
const ORIGIN = 'http://figma.test';
const BROWSER_PATH = join(userInfo().homedir, 'Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell');

type Ask = { text: string; style: FigmaTextStyle; width: number | null };

const keyOf = ({ text, style, width }: Ask) => JSON.stringify([text, style.fontFamily, style.fontSize, style.fontWeight, style.lineHeightPx, style.letterSpacing, style.textCase, width && Math.round(width * 100)]);

async function measureAll(browser: Browser, asks: Ask[]): Promise<Measured[]> {
  const tab = await browser.newPage();
  const sizes = await tab.evaluate((items) => items.map(({ text, style, width }) => {
    const node = document.createElement('div');
    node.textContent = text;
    node.style.cssText = `position:absolute;left:0;top:0;font-family:"${style.fontFamily}",sans-serif;font-size:${style.fontSize}px;font-weight:${style.fontWeight};line-height:${style.lineHeightPx}px;letter-spacing:${style.letterSpacing ?? 0}px;text-transform:${style.textCase === 'UPPER' ? 'uppercase' : 'none'};${width === null ? 'white-space:nowrap' : `width:${width}px;white-space:normal`}`;
    document.body.append(node);
    const box = node.getBoundingClientRect();
    node.remove();

    return { w: box.width, h: box.height };
  }), asks);
  await tab.close();

  return sizes;
}

async function solvedFile(browser: Browser): Promise<FigmaFile> {
  const table = new Map<string, Measured>();
  for (let round = 0; round < 8; round++) {
    const missing = new Map<string, Ask>();
    const measure: TextMeasure = (text, style, width) => {
      const ask = { text, style, width };
      const known = table.get(keyOf(ask));
      if (!known) {
        missing.set(keyOf(ask), ask);
      }

      return known ?? { w: text.length * (style.fontSize ?? 14) * 0.55, h: style.lineHeightPx ?? 20 };
    };
    const file = studioScreens(measure);
    if (missing.size === 0) {
      return file;
    }
    const asks = [...missing.values()];
    (await measureAll(browser, asks)).forEach((size, at) => table.set(keyOf(asks[at]!), size));
  }
  throw new Error('text measurements did not settle');
}

const pageOf = (css: string, body: string) => `<!doctype html><meta charset="utf-8"><style>body{margin:0}${css}</style>${body}`;

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? filesIn(join(dir, name)).map((file) => join(name, file)) : [name]));
}

function write(dir: string, emitted: EmittedFile[]) {
  for (const { path, content } of emitted) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

const allCss = (dir: string, emitted: EmittedFile[]) => emitted.filter((file) => file.path.endsWith('.css')).map((file) => readFileSync(join(dir, file.path), 'utf8')).join('\n');

async function reactPage(dir: string, emitted: EmittedFile[], page: string): Promise<string> {
  write(dir, emitted);
  const entry = join(dir, `entry-${page.replace(/\W+/g, '-')}.tsx`);
  writeFileSync(entry, `import { renderToStaticMarkup } from 'react-dom/server';\nimport Page from './${page.replace(/\.tsx$/, '')}';\nexport default renderToStaticMarkup(<Page />);\n`);
  const out = `${entry}.mjs`;
  await build({ entryPoints: [entry], outfile: out, bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.css': 'empty' }, logLevel: 'silent', absWorkingDir: join(HERE, '..') });
  const html = (await import(`${pathToFileURL(out).href}?${Math.random()}`)).default as string;

  return pageOf(allCss(dir, emitted), html);
}

async function sveltePage(dir: string, emitted: EmittedFile[], page: string): Promise<string> {
  let css = '';
  const lib = pathToFileURL(join(dir, 'src/lib')).href;
  for (const { path, content } of emitted.filter((file) => file.path.endsWith('.svelte'))) {
    const compiled = compile(content, { generate: 'server', filename: path, css: 'external' });
    css += compiled.css?.code ?? '';
    mkdirSync(dirname(join(dir, `${path}.mjs`)), { recursive: true });
    writeFileSync(join(dir, `${path}.mjs`), compiled.js.code.replaceAll("$lib", lib).replaceAll(".svelte'", ".svelte.mjs'"));
  }
  const { render } = await import('svelte/server');
  const component = (await import(`${pathToFileURL(join(dir, `${page}.mjs`)).href}?${Math.random()}`)).default;

  return pageOf(css, render(component, { props: {} }).body.replace(/<!--[\s\S]*?-->/g, ''));
}

const png = (color: number) => sharp({ create: { width: 64, height: 64, channels: 3, background: { r: color, g: 90, b: 160 } } }).png().toBuffer();

async function shot(context: BrowserContext, html: string, width: number, height: number, image: Buffer): Promise<Buffer> {
  const tab = await context.newPage();
  await tab.setViewportSize({ width, height });
  await tab.route(`${ORIGIN}/**`, (route) => (route.request().url().endsWith('.png') ? route.fulfill({ contentType: 'image/png', body: image }) : route.fulfill({ contentType: 'text/html', body: html })));
  await tab.goto(`${ORIGIN}/page`);
  const out = await tab.screenshot({ clip: { x: 0, y: 0, width, height } });
  await tab.close();

  return out;
}

async function differing(a: Buffer, b: Buffer): Promise<number> {
  const [left, right] = await Promise.all([a, b].map((one) => sharp(one).ensureAlpha().raw().toBuffer()));
  let count = 0;
  for (let at = 0; at < left!.length; at += 4) {
    count += [0, 1, 2].some((channel) => Math.abs(left![at + channel]! - right![at + channel]!) > CHANNEL_TOLERANCE) ? 1 : 0;
  }

  return count / (left!.length / 4);
}

async function sideBySide(name: string, shots: Buffer[], labels: string[]) {
  if (!SHOTS) {
    return;
  }
  mkdirSync(SHOTS, { recursive: true });
  const metas = await Promise.all(shots.map((one) => sharp(one).metadata()));
  const height = Math.max(...metas.map((meta) => meta.height!));
  const gap = 24;
  const width = metas.reduce((sum, meta) => sum + meta.width! + gap, gap);
  let left = gap;
  const layers = shots.map((input, at) => {
    const layer = { input, left, top: gap + 24 };
    left += metas[at]!.width! + gap;

    return layer;
  });
  const captions = labels.map((label, at) => ({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="24"><text x="0" y="18" font-family="Helvetica" font-size="16" fill="#111">${label}</text></svg>`), left: layers[at]!.left, top: 0 }));
  await sharp({ create: { width, height: height + gap * 2 + 24, channels: 3, background: '#e7e5e4' } }).composite([...layers, ...captions]).png().toFile(join(SHOTS, `${name}.png`));
}

describe('Figma screens become pages that render like the design', () => {
  let browser: Browser;
  let context: BrowserContext;
  let file: FigmaFile;
  let image: Buffer;

  beforeAll(async () => {
    mkdirSync(SCRATCH, { recursive: true });
    browser = await chromium.launch({ executablePath: BROWSER_PATH });
    context = await browser.newContext();
    file = await solvedFile(browser);
    image = await png(40);
  }, TIMEOUT_MS);

  afterAll(async () => {
    await browser?.close();
    rmSync(SCRATCH, { recursive: true, force: true });
  });

  const plan = (framework: Framework, routing: Routing, routesDir: string, styling = Styling.ScopedCss) =>
    planImport({ file, images: SCREEN_IMAGES, tokens: [], existing: [], links: {}, framework, styling, directory: framework === Framework.React ? 'src/components/figma' : 'src/lib/components/figma', pages: { picks: screensOf(file).map((screen) => ({ id: screen.id, mode: ScreenMode.Page })), routing, routesDir, taken: [] } });

  const frames = () => screensOf(file).flatMap((screen) => screen.frames.map((frame) => ({ screen, frame })));

  it('finds the three screens and the messy one, home in two sizes', () => {
    const screens = screensOf(file);

    expect(screens.map((screen) => [screen.name, screen.frames.map((frame) => frame.widthClass)])).toEqual([
      ['Home', [WidthClass.Desktop, WidthClass.Phone]],
      ['Pricing', [WidthClass.Desktop]],
      ['Sign in', [WidthClass.Desktop]],
      ['Landing (messy)', [WidthClass.Desktop]]
    ]);
  });

  const targets: { label: string; framework: Framework; routing: Routing; routesDir: string; entry: (route: string) => string }[] = [
    { label: 'Next app routes', framework: Framework.React, routing: Routing.NextApp, routesDir: 'app', entry: (route) => `app/${route}/page.tsx` },
    { label: 'Vite React pages', framework: Framework.React, routing: Routing.Pages, routesDir: 'src/pages', entry: (route) => `src/pages/${route[0]!.toUpperCase()}${route.slice(1).replace(/-./g, (found) => found[1]!.toUpperCase())}.tsx` },
    { label: 'SvelteKit routes', framework: Framework.Svelte, routing: Routing.SvelteKit, routesDir: 'src/routes', entry: (route) => `src/routes/${route}/+page.svelte` }
  ];

  for (const target of targets) {
    it(`${target.label}: every screen, every size, matches the expected render`, async () => {
      const dir = mkdtempSync(join(SCRATCH, 'run-'));
      const emitted = plan(target.framework, target.routing, target.routesDir);
      const rendered = new Map<string, string>();
      for (const result of emitted.pages) {
        const entry = target.entry(result.route);
        const html = target.framework === Framework.React ? await reactPage(dir, emitted.files, entry) : await sveltePage(dir, emitted.files, entry);
        rendered.set(result.screen, html);
      }

      for (const { screen, frame } of frames()) {
        const height = Math.ceil(frame.node.absoluteBoundingBox!.height);
        const expected = await shot(context, pageOf('', referenceHtml(frame.node, SCREEN_IMAGES)), frame.width, height, image);
        const actual = await shot(context, rendered.get(screen.name)!, frame.width, height, image);
        const share = await differing(expected, actual);
        await sideBySide(`${target.label.replace(/\W+/g, '-').toLowerCase()}__${screen.slug}-${frame.widthClass}`, [expected, actual], ['Figma expected render', `Our page (${target.label})`]);

        expect({ screen: screen.name, size: frame.widthClass, share: share <= MAX_DIFFERING_SHARE ? 0 : share }).toEqual({ screen: screen.name, size: frame.widthClass, share: 0 });
      }
    }, TIMEOUT_MS);
  }

  it('Next app routes with Tailwind 4: every screen, every size, matches the expected render', async () => {
    const { compile } = await import('@tailwindcss/node');
    const dir = mkdtempSync(join(SCRATCH, 'run-'));
    const emitted = plan(Framework.React, Routing.NextApp, 'app', Styling.Tailwind);
    const classes = [...emitted.files.map((one) => one.content).join('').matchAll(/className="([^"]*)"/g)].flatMap((found) => found[1]!.split(' '));
    const css = (await compile('@import "tailwindcss";', { base: process.cwd(), onDependency: () => undefined })).build(classes);
    const rendered = new Map<string, string>();
    for (const result of emitted.pages) {
      rendered.set(result.screen, (await reactPage(dir, emitted.files, `app/${result.route}/page.tsx`)).replace('<style>', `<style>${css}`));
    }

    for (const { screen, frame } of frames()) {
      const height = Math.ceil(frame.node.absoluteBoundingBox!.height);
      const expected = await shot(context, pageOf('', referenceHtml(frame.node, SCREEN_IMAGES)), frame.width, height, image);
      const actual = await shot(context, rendered.get(screen.name)!, frame.width, height, image);
      await sideBySide(`tailwind-next__${screen.slug}-${frame.widthClass}`, [expected, actual], ['Figma expected render', 'Our page (Tailwind 4)']);

      expect({ screen: screen.name, size: frame.widthClass, share: await differing(expected, actual) <= MAX_DIFFERING_SHARE }).toEqual({ screen: screen.name, size: frame.widthClass, share: true });
    }
  }, TIMEOUT_MS);

  for (const framework of [Framework.React, Framework.Svelte]) {
    it(`board frames in ${framework}: the frame renders like the design at its own size`, async () => {
      const dir = mkdtempSync(join(SCRATCH, 'run-'));
      const emitted = plan(framework, framework === Framework.React ? Routing.NextApp : Routing.SvelteKit, 'x');
      const board = planBoard({ sources: figmaScreens(file, {}, SCREEN_IMAGES), tokens: [], framework, componentDir: framework === Framework.React ? 'src/components/figma' : 'src/lib/components/figma', boardDir: '.feega/boards/home', resolve: (id) => emitted.refs[id], screens: ['screen-home'] });
      const frames = board.frames.map((frame, at) => ({ ...frame, path: `.feega/boards/home/frame-${at}.${frame.ext}` }));
      const everything = [...emitted.files.filter((one) => !one.path.startsWith('x/')), ...frames.map((frame) => ({ path: frame.path, content: frame.content }))];
      for (const [at, frame] of frames.entries()) {
        const html = framework === Framework.React ? await reactPage(dir, everything, frame.path) : await sveltePage(dir, everything, frame.path);
        const node = screensOf(file)[0]!.frames[at]!.node;
        const expected = await shot(context, pageOf('', referenceHtml(node, SCREEN_IMAGES)), frame.w, frame.h, image);
        const actual = await shot(context, html, frame.w, frame.h, image);
        await sideBySide(`board-frame-${framework}__${frame.name.replace(/\W+/g, '-').toLowerCase()}`, [expected, actual], ['Figma expected render', `Board frame (${framework})`]);

        expect(await differing(expected, actual)).toBeLessThanOrEqual(MAX_DIFFERING_SHARE);
      }
    }, TIMEOUT_MS);
  }

  it('says what it could not carry over', () => {
    const { warnings } = plan(Framework.React, Routing.NextApp, 'app');

    expect(warnings.some((warning) => warning.includes('Landing (messy): 1 layer kept its default name') || warning.includes('Landing (messy): 2 layers kept their default name'))).toBe(true);
    expect(warnings.some((warning) => warning.includes('has an image fill, not imported'))).toBe(true);
  });
});
