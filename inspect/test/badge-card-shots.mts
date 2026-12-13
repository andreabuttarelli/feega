import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';
import { breakpointsOf } from '../src/host/breakpoints.ts';
import { themesOf } from '../src/host/themes.ts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const PROBE_WAIT_MS = 90_000;
const DRIFT = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/design-drift');
const PRICING_FILE = 'src/routes/pricing/+page.svelte';
mkdirSync(SHOTS, { recursive: true });

const CSS = `:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}:global(a){display:inline-block;background:#ff6a1a;color:#fff;padding:14px 28px;border-radius:12px;text-decoration:none;margin:0 16px 16px 0}.hero{padding:90px 64px;font-size:26px}h1{font-size:76px;margin:0 0 20px}.sub{opacity:.8}.note{min-height:24px}.grad{font-size:44px;margin:0 0 12px;background:linear-gradient(90deg,#ff6a1a,#2d7dff);-webkit-background-clip:text;background-clip:text;color:transparent}.faint{color:#2a3158;font-size:18px}.wide{width:760px;padding:18px;border:1px solid #38406a;border-radius:12px;margin:20px 0}`;

function site(prefix: string, write: (root: string, file: string, text: string) => void): string {
  const root = mkdtempSync(join(tmpdir(), prefix));
  cpSync(SITE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  write(root, 'src/routes/+page.svelte', '');
  return root;
}

function withImpeccable(root: string) {
  if (existsSync(join(root, 'node_modules/impeccable'))) {
    return;
  }
  mkdirSync(join(root, 'node_modules/.bin'), { recursive: true });
  symlinkSync(join(MODULES, 'impeccable'), join(root, 'node_modules/impeccable'));
  symlinkSync(join(MODULES, '.bin/impeccable'), join(root, 'node_modules/.bin/impeccable'));
}

const put = (root: string, file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

const positionOf = (source: string, needle: string) => {
  const lines = source.split('\n');
  const line = lines.findIndex((one) => one.includes(needle));

  return `${line + 1}:${lines[line].indexOf(needle) + 1}`;
};


const PRICING = `<script>
  import { onMount } from 'svelte';
  import Button from '$lib/Button.svelte';
  onMount(() => console.error('Plan table failed to load'));
</script>

<section class="hero">
  <h1>Pricing</h1>
  <p class="sub">One plan for every studio.</p>
  <p class="note"></p>
  <h2 class="grad">Plans for every studio</h2>
  <p class="faint">Don’t worry, cancel any time. It&apos;s easy.</p>
  <div class="wide">Annual billing saves two months on every seat</div>
  <img src="/plans-missing.png" alt="Plan comparison" width="160" height="60" />
  <p class="lede">Unlock seamless billing. We don't lock you in.</p>
  <h3>Empower robust teams</h3>
  <Button variant="primary">Choose plan</Button>
  <button class="cta">Buy now</button>
  <a class="edge" href="/gone-edge">Sign in</a>
  <a class="low" href="/gone-low">Pay now</a>
  <div class="gap"></div>
  <footer class="foot"><a class="legal" href="/gone-foot">Terms</a></footer>
  <a href="/signup">Start free — no card</a><a href="/gone">Compare plans</a><a href="/about">Learn more…</a>
</section>

<style>${CSS}
  .cta { padding: 6px 10px; border-radius: 0; background: #ff6a1a; color: #ffffff; font-size: 14px; }
  .lede { color: #fff; }
  .edge { position: fixed; top: 18px; right: 14px; margin: 0; padding: 8px 14px; z-index: 9; }
  .gap { height: 520px; }
  .foot { padding: 0 0 0; }
  .low { position: fixed; bottom: 10px; left: 50%; margin: 0; padding: 8px 14px; z-index: 9; }
</style>
`;

const full = site('hub-full-', (root) => {
  put(root, '.gitignore', 'node_modules\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  put(root, 'src/routes/+page.svelte', `<section class="hero"><h1>Home</h1><a href="/pricing">See pricing</a></section><style>${CSS}</style>`);
  put(root, PRICING_FILE, PRICING);
  put(root, 'src/app.css', readFileSync(join(DRIFT, 'src/app.css'), 'utf8'));
  put(root, 'src/lib/Button.svelte', readFileSync(join(DRIFT, 'src/lib/Button.svelte'), 'utf8'));
  put(root, 'src/routes/pricing/+error.svelte', `<h1>Something broke</h1>`);
  put(root, 'src/routes/signup/+page.svelte', `<section class="hero"><h1>Sign up</h1><a href="/pricing">Back to pricing</a></section><style>${CSS}</style>`);
  put(root, 'src/routes/about/+page.svelte', `<section class="hero"><h1>About</h1><a href="/pricing">Pricing</a></section><style>${CSS}</style>`);
  const at = (needle: string) => `${PRICING_FILE}:${positionOf(PRICING, needle)}`;
  const field = (id: string, label: string, needle: string, tag: string) => ({ id, label, group: 'Pricing', type: 'text', at: at(needle), tag });
  put(root, 'feega.content.json', JSON.stringify({ version: 1, base: 'main', fields: [field('pricing.title', 'Headline', '<h1>', 'h1'), field('pricing.sub', 'Subtitle', '<p class="sub">', 'p'), field('pricing.note', 'Footnote', '<p class="note">', 'p'), field('pricing.billing', 'Billing line', '<div class="wide">', 'div')] }));
});

async function closeToast(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const text = [...document.querySelectorAll('*')].find((el) => el.children.length === 0 && el.textContent?.includes("isn't installed"));
    let box = text?.parentElement ?? null;
    while (box && box.querySelectorAll('button').length < 2) {
      box = box.parentElement;
    }
    box?.querySelector('button')?.click();
  });
}

async function shoot(page: import('@playwright/test').Page, name: string) {
  await closeToast(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, name) });
}

async function clickIn(panel: Awaited<ReturnType<typeof openPanel>>, selector: string) {
  const box = (await panel.frame.locator(selector).first().boundingBox())!;
  await panel.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function open(root: string, route: string, size = 'full') {
  const panel = await openPanel(root, DARK);
  await panel.page.setViewportSize({ width: 1600, height: 1000 });
  await panel.page.waitForTimeout(SETTLE_MS);
  await panel.reply({ kind: 'app', url: panel.url, styling: panel.styling, prefs: { size, custom: { width: 1280, height: 800 }, barClosed: false, editorMode: 'design', route }, breakpoints: await breakpointsOf(root), themes: await themesOf(root) });
  await panel.page.frameLocator('[data-testid=app-frame]').locator('body').waitFor({ timeout: 60_000 });
  await panel.page.waitForTimeout(SETTLE_MS);
  await closeToast(panel.page);

  return panel;
}


const MARGIN_PX = 8;

async function toHubReady(panel: Awaited<ReturnType<typeof openPanel>>) {
  const { page } = panel;
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=pages-canvas]').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=issue-badge]').length > 0, null, { timeout: PROBE_WAIT_MS });
  await page.waitForTimeout(SETTLE_MS * 2);
  await page.locator('[data-mode=design]').first().click();
  await page.waitForTimeout(SETTLE_MS * 2);
  await page.locator('[title^="Reload"]').click();
  await page.waitForTimeout(SETTLE_MS * 2);
  await closeToast(page);
  await page.locator('[data-testid=problem-badge]').first().waitFor({ timeout: 30_000 });
}

async function badgeBy(page: import('@playwright/test').Page, axis: 'x' | 'y') {
  const boxes = await page.locator('[data-testid=problem-badge]').evaluateAll((els) => els.map((el, index) => ({ index, ...el.getBoundingClientRect().toJSON() })));
  const sorted = boxes.filter((b) => b.width > 0).sort((a, b) => b[axis] - a[axis]);

  return page.locator('[data-testid=problem-badge]').nth(sorted[0].index);
}

async function cardFits(page: import('@playwright/test').Page) {
  const box = await page.locator('[data-testid=problem-card]').boundingBox();
  const view = page.viewportSize()!;
  console.log('CARD', JSON.stringify(box), 'fits', box!.x >= MARGIN_PX - 1 && box!.y >= MARGIN_PX - 1 && box!.x + box!.width <= view.width - MARGIN_PX + 1 && box!.y + box!.height <= view.height - MARGIN_PX + 1);
}

async function hoverShot(panel: Awaited<ReturnType<typeof openPanel>>, axis: 'x' | 'y', name: string) {
  const { page } = panel;
  const badge = await badgeBy(page, axis);
  await badge.hover();
  await page.locator('[data-testid=problem-card]').waitFor({ timeout: 5000 });
  await page.waitForTimeout(500);
  console.log('DOT', JSON.stringify(await badge.boundingBox()), JSON.stringify(await page.locator('[data-testid=problem-dot]').first().boundingBox()), page.viewportSize());
  console.log('STYLE', await page.locator('[data-testid=problem-card]').evaluate((el) => `${el.getAttribute('style')} sh=${el.scrollHeight} oh=${(el as HTMLElement).offsetHeight}`));
  console.log('BACKDROP', JSON.stringify(await page.locator('.backdrop').first().boundingBox()));
  await cardFits(page);
  await shoot(page, name);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(500);
}

type Panel = Awaited<ReturnType<typeof openPanel>>;

async function cardShot(panel: Panel, matches: (card: { text: string; items: number }) => boolean, name: string) {
  const { page } = panel;
  const count = await page.locator('[data-testid=problem-badge]').count();
  for (let index = 0; index < count; index += 1) {
    const badge = page.locator('[data-testid=problem-badge]').nth(index);
    if (!(await badge.isVisible())) {
      continue;
    }
    await badge.hover();
    await page.waitForTimeout(400);
    const card = page.locator('[data-testid=problem-card]');
    const seen = (await card.count()) ? { text: await card.innerText(), items: await card.locator('[data-testid=problem-item]').count() } : null;
    if (seen && matches(seen)) {
      await page.waitForTimeout(300);
      await cardFits(page);
      await shoot(page, name);
      await page.mouse.move(5, 5);
      await page.waitForTimeout(400);
      return;
    }
    await page.mouse.move(5, 5);
    await page.waitForTimeout(300);
  }
  throw new Error(`no card for ${name}`);
}

async function cardTop(page: import('@playwright/test').Page) {
  return (await page.locator('[data-testid=problem-card]').boundingBox())!.y;
}

async function boxesOf(page: import('@playwright/test').Page) {
  return page.locator('[data-testid=problem-badge]').evaluateAll((els) => els.map((el, index) => ({ index, ...el.getBoundingClientRect().toJSON() })));
}

async function scrollShots(panel: Panel) {
  const { page } = panel;
  const body = page.frameLocator('[data-testid=app-frame]').locator('body');
  const middle = (await boxesOf(page)).filter((b) => b.width > 0 && b.x > 360 && b.y > 250 && b.y < 600).sort((a, b) => a.y - b.y)[0];
  await page.locator('[data-testid=problem-badge]').nth(middle.index).hover();
  await page.locator('[data-testid=problem-card]').waitFor({ timeout: 5000 });
  await page.waitForTimeout(400);
  const before = await cardTop(page);
  const card = (await page.locator('[data-testid=problem-card]').boundingBox())!;
  await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
  await body.evaluate(() => window.scrollBy(0, 40));
  console.log('SCROLLY', await body.evaluate(() => window.scrollY));
  await page.waitForTimeout(900);
  console.log('SCROLL CARD', before, '->', await cardTop(page));
  await shoot(page, '25-card-scroll.png');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(400);
  await body.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(800);
  const lowest = (await boxesOf(page)).filter((b) => b.width > 0 && b.y < 960).sort((a, b) => b.y - a.y)[0];
  await page.locator('[data-testid=problem-badge]').nth(lowest.index).hover();
  await page.locator('[data-testid=problem-card]').waitFor({ timeout: 5000 });
  await page.waitForTimeout(500);
  console.log('FOOTER BADGE', JSON.stringify(lowest), 'CARD', JSON.stringify(await page.locator('[data-testid=problem-card]').boundingBox()), 'AREA', JSON.stringify(await page.locator('.backdrop').first().boundingBox()), page.viewportSize());
  await shoot(page, '25-card-footer.png');
  await page.mouse.move(5, 5);
}

const wide = await open(full, '/pricing');
await toHubReady(wide);
if (process.env.ONLY_SCROLL) {
  await scrollShots(wide);
  await wide.close();
  process.exit(0);
}
await cardShot(wide, (card) => card.items <= 2 && card.text.split('Unlinked colour').length - 1 === card.items, '21-card-ds.png');
await cardShot(wide, (card) => card.items === 1 && card.text.includes('Broken link'), '21-card-error.png');
await cardShot(wide, (card) => card.items === 3, '21-card-multi.png');
if (process.env.ONLY_CARD_UI) {
  await wide.close();
  process.exit(0);
}
await hoverShot(wide, 'x', '14-card-right.png');
await hoverShot(wide, 'x', '14-card-rightbar.png');
await hoverShot(wide, 'y', '14-card-bottom.png');
const ignoring = await badgeBy(wide.page, 'x');
await ignoring.hover();
await wide.page.locator('[data-testid=problem-card] [data-testid=problem-ignore]').first().waitFor({ timeout: 5000 });
await shoot(wide.page, '15-card-ignore.png');
const before = await wide.page.locator('[data-testid=problem-badge]').count();
await wide.page.locator('[data-testid=problem-card] [data-testid=problem-ignore]').first().click();
await wide.page.waitForTimeout(2500);
console.log('BADGES', before, '->', await wide.page.locator('[data-testid=problem-badge]').count());
await wide.page.mouse.move(5, 5);
await clickIn(wide, 'a.edge');
await wide.page.locator('[data-testid=element-issues-tab]').click();
await wide.page.waitForTimeout(800);
const reveal = wide.page.locator('[data-testid=show-ignored]');
console.log('SHOW IGNORED', await reveal.count());
if (await reveal.count()) {
  await reveal.click();
}
await shoot(wide.page, '16-show-ignored.png');
await wide.close();

const phone = await open(full, '/pricing', 'phone-375');
await toHubReady(phone);
await hoverShot(phone, 'x', '14-card-phone.png');
await phone.close();
console.log('badge card shots: ok');
process.exit(0);
