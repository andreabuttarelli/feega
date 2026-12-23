import { userInfo } from 'node:os';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright';
import sharp from 'sharp';
import { compile } from 'svelte/compiler';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { designSystem, messyFile } from './fixtures';
import { Styling } from './emit-style';
import type { EmittedFile } from './emit-shared';
import { Framework, planImport } from './import-plan';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRATCH = join(HERE, '..', '.render');
const VIEWPORT = { width: 260, height: 120 };
const MAX_DIFFERING_PIXELS = 0;
const CHANNEL_TOLERANCE = 8;
const TIMEOUT_MS = 60_000;
const BROWSER_PATH = join(userInfo().homedir, 'Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell');

const EXPECTED_CSS = `
.b { display: flex; flex-direction: row; gap: 8px; justify-content: center; align-items: center; padding: 10px 16px; background: #1d4ed8; border-radius: 8px; border: 0; cursor: pointer; }
.b:hover { background: #1e40af; }
.b span { font-family: "Inter", sans-serif; font-size: 14px; font-weight: 600; line-height: 20px; color: #ffffff; }
.b.secondary { background: #e5e7eb; }
.b.secondary:hover { background: #d1d5db; }
.b.secondary span { color: #111827; }
`;

const expectedHtml = (secondary: boolean) => `<button class="b${secondary ? ' secondary' : ''}"><span>Button</span></button>`;

const page = (css: string, html: string) => `<!doctype html><style>body{margin:0;padding:20px;background:#fff}button{font:inherit}${css}</style>${html}`;

const files = (framework: Framework, file = designSystem()) => planImport({ file, tokens: [], existing: [], links: {}, framework, styling: Styling.ScopedCss, directory: '' }).files;

function write(dir: string, emitted: EmittedFile[]) {
  for (const { path, content } of emitted) {
    writeFileSync(join(dir, path), content);
  }
}

async function renderReact(dir: string, emitted: EmittedFile[], name: string, props: string) {
  write(dir, emitted);
  const entry = join(dir, 'entry.tsx');
  writeFileSync(entry, `import { renderToStaticMarkup } from 'react-dom/server';\nimport { ${name} } from './${name}';\nexport default renderToStaticMarkup(<${name} ${props} />);\n`);
  const out = join(dir, 'entry.mjs');
  await build({ entryPoints: [entry], outfile: out, bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.css': 'empty' }, logLevel: 'silent', absWorkingDir: join(HERE, '..') });
  const html = (await import(`${pathToFileURL(out).href}?${Math.random()}`)).default as string;

  return page(emitted.filter((file) => file.path.endsWith('.css')).map((file) => file.content).join('\n'), html);
}

async function renderSvelte(dir: string, emitted: EmittedFile[], name: string, props: Record<string, unknown>) {
  let css = '';
  for (const { path, content } of emitted) {
    const compiled = compile(content, { generate: 'server', filename: path, css: 'external' });
    css += compiled.css?.code ?? '';
    writeFileSync(join(dir, `${path}.mjs`), compiled.js.code.replaceAll(".svelte'", ".svelte.mjs'"));
  }
  const { render } = await import('svelte/server');
  const component = (await import(`${pathToFileURL(join(dir, `${name}.svelte.mjs`)).href}?${Math.random()}`)).default;

  return page(css, render(component, { props }).body);
}

describe('emitted code compiles and renders like the design', () => {
  let browser: Browser;
  let dir: string;

  beforeAll(async () => {
    mkdirSync(SCRATCH, { recursive: true });
    dir = mkdtempSync(join(SCRATCH, 'run-'));
    browser = await chromium.launch({ executablePath: BROWSER_PATH });
  }, TIMEOUT_MS);

  afterAll(async () => {
    await browser?.close();
    rmSync(SCRATCH, { recursive: true, force: true });
  });

  async function shot(html: string, hover = false): Promise<Buffer> {
    const context = await browser.newContext({ viewport: VIEWPORT });
    const tab = await context.newPage();
    await tab.setContent(html);
    if (hover) {
      await tab.hover('button');
    }
    const png = await tab.screenshot();
    await context.close();

    return png;
  }

  async function differing(a: Buffer, b: Buffer): Promise<number> {
    const [left, right] = await Promise.all([a, b].map((png) => sharp(png).ensureAlpha().raw().toBuffer()));
    let count = 0;
    for (let at = 0; at < left!.length; at += 4) {
      const off = [0, 1, 2].some((channel) => Math.abs(left![at + channel]! - right![at + channel]!) > CHANNEL_TOLERANCE);
      count += off ? 1 : 0;
    }

    return count;
  }

  const cases = [
    { label: 'primary', secondary: false, props: 'variant="primary"', hover: false },
    { label: 'secondary', secondary: true, props: 'variant="secondary"', hover: false },
    { label: 'primary hover', secondary: false, props: 'variant="primary"', hover: true }
  ];

  for (const { label, secondary, props, hover } of cases) {
    it(`Button ${label}: React and Svelte match the expected render`, async () => {
      const expected = await shot(page(EXPECTED_CSS, expectedHtml(secondary)), hover);
      const react = await shot(await renderReact(dir, files(Framework.React), 'Button', props), hover);
      const svelte = await shot(await renderSvelte(dir, files(Framework.Svelte), 'Button', { variant: secondary ? 'secondary' : 'primary' }), hover);

      expect(await differing(react, expected)).toBeLessThanOrEqual(MAX_DIFFERING_PIXELS);
      expect(await differing(svelte, expected)).toBeLessThanOrEqual(MAX_DIFFERING_PIXELS);
    }, TIMEOUT_MS);
  }

  it('Button with Tailwind 4 utilities renders like the expected button', async () => {
    const { compile } = await import('@tailwindcss/node');
    const emitted = planImport({ file: designSystem(), tokens: [], existing: [], links: {}, framework: Framework.React, styling: Styling.Tailwind, directory: '' }).files;
    const html = await renderReact(dir, emitted, 'Button', 'variant="primary"');
    const classes = [...emitted.map((file) => file.content).join('').matchAll(/className="([^"]*)"/g)].flatMap((found) => found[1]!.split(' '));
    const css = (await compile('@tailwind utilities;', { base: process.cwd(), onDependency: () => undefined })).build(classes);
    const expected = await shot(page(EXPECTED_CSS, expectedHtml(false)));

    const actual = await shot(html.replace('<style>', `<style>${css}`));
    expect(await differing(actual, expected)).toBeLessThanOrEqual(MAX_DIFFERING_PIXELS);
  }, TIMEOUT_MS);

  it('Card imports Button in both frameworks and renders the override', async () => {
    const react = await renderReact(dir, files(Framework.React), 'Card', '');
    const svelte = await renderSvelte(dir, files(Framework.Svelte), 'Card', {});

    for (const html of [react, svelte]) {
      expect(html).toContain('Buy now');
      expect(html).toContain('Pro plan');
    }
  }, TIMEOUT_MS);

  it('the messy file compiles in both frameworks', async () => {
    const react = await renderReact(dir, files(Framework.React, messyFile()), 'Toggle', 'size="large" kind="solid"');
    const svelte = await renderSvelte(dir, files(Framework.Svelte, messyFile()), 'Toggle', { size: 'large', kind: 'solid' });

    expect(react).toContain('data-size="large"');
    expect(svelte).toContain('data-size="large"');
  }, TIMEOUT_MS);
});
