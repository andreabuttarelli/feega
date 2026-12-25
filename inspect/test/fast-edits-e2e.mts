import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LAYOUT_CHAT = '1';
process.env.PANEL_PORT ??= '6148';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'fast-home-'));

const START_MS = 60_000;
const PICTURES_MS = 6000;
const AT_ONCE_MS = 150;

const root = mkdtempSync(join(tmpdir(), 'fast-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
const LAYOUT = join(root, 'src/routes/+page.svelte');

const { openPanel } = await import('./harness.mts');
const panel = await openPanel(root);
const { page } = panel;
page.setDefaultTimeout(15_000);
const failures: string[] = [];

async function check(name: string, run: () => Promise<void>) {
  try {
    await run();
    console.log('ok', name);
  } catch (error) {
    failures.push(name);
    console.log('FAIL', name, (error as Error).message.replace(/\s+/g, ' ').slice(0, 400));
  }
}

const cards = page.locator('[data-testid=pages-canvas] [data-testid=canvas-frame] iframe[data-ready=true]');
await cards.first().waitFor({ state: 'attached', timeout: START_MS });
await page.waitForTimeout(PICTURES_MS);

await page.evaluate(() => {
  const seen = { pictures: 0 };
  Object.assign(window, { seen });
  addEventListener('message', (event) => void (/capture/i.test(String(event.data?.type)) && seen.pictures++));
});
const pictures = () => page.evaluate(() => (window as unknown as { seen: { pictures: number } }).seen.pictures);

await page.keyboard.press('Meta+Shift+Backslash');
const row = page.locator('[data-layer]').filter({ has: page.locator('button[aria-label=Hide]') }).first();
await row.waitFor();
const source = (await row.getAttribute('data-layer'))!;
const file = join(root, source.replace(/:\d+:\d+$/, ''));

const flip = (label: 'Hide' | 'Show') =>
  page.evaluate(
    ({ source, label }) =>
      new Promise<number>((resolve) => {
        const frame = document.querySelector<HTMLIFrameElement>('[data-testid=pages-canvas] iframe.shown')!;
        const since = performance.now();
        const hear = (event: MessageEvent) => {
          if (event.data?.flipped) {
            removeEventListener('message', hear);
            resolve(performance.now() - since);
          }
        };
        addEventListener('message', hear);
        frame.contentWindow!.postMessage({ watchFor: source, gone: label === 'Hide' }, '*');
        document.querySelector<HTMLElement>(`[data-layer="${CSS.escape(source)}"] button[aria-label=${label}]`)!.click();
      }),
    { source, label }
  );

for (const frame of page.frames()) {
  await frame
    .evaluate(() =>
      addEventListener('message', (event) => {
        if (!event.data?.watchFor) {
          return;
        }
        const look = () => {
          const element = document.querySelector(`[data-feega-src="${event.data.watchFor}"]`);
          (!element || element.getBoundingClientRect().height === 0) === event.data.gone ? parent.postMessage({ flipped: true }, '*') : requestAnimationFrame(look);
        };
        look();
      })
    )
    .catch(() => undefined);
}

for (const label of ['Hide', 'Show'] as const) {
  await check(`${label}: the page answers before the file is written`, async () => {
    const took = await flip(label);
    console.log(label, Math.round(took), 'ms');
    assert.ok(took < AT_ONCE_MS, `${took} ms`);
    await page.waitForTimeout(2500);
    assert.equal(/display:\s*none/.test(readFileSync(file, 'utf8')), label === 'Hide');
  });
}

await check('pictures: an open page is not drawn again after an edit', async () => {
  const before = await pictures();
  writeFileSync(LAYOUT, `${readFileSync(LAYOUT, 'utf8')}\n<p>one more</p>\n<div style="height:300px"></div>\n`);
  await page.waitForTimeout(PICTURES_MS);
  assert.equal((await pictures()) - before, 0);
});

await panel.close();
process.exit(failures.length ? 1 : 0);
