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

const bare = site('hub-empty-', (root) => {
  put(root, 'src/routes/+page.svelte', `<section class="hero"><h1>Lonely</h1><p>Nothing points here.</p></section><style>${CSS}</style>`);
  ['about', 'blog', 'docs'].forEach((dir) => put(root, `src/routes/${dir}/+page.svelte`, ''));
});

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
  <a href="/signup">Start free — no card</a><a href="/gone">Compare plans</a><a href="/about">Learn more…</a>
</section>

<style>${CSS}
  .cta { padding: 6px 10px; border-radius: 0; background: #ff6a1a; color: #ffffff; font-size: 14px; }
  .lede { color: #fff; }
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

const PERSONAS = ['mia', 'leo'].map((slug) => ({ slug, name: slug === 'mia' ? 'Mia' : 'Leo', role: 'Founder', companyType: 'Agency', goals: 'Ship', frustrations: 'Handoffs', techSavvy: 4, device: 'desktop', patience: 2, priceSensitivity: 5, wouldPay: '20', notes: 'Notes' }));
const NOW = Date.now();
const note = (id: string, persona: string, severity: string, text: string, needle: string) => ({ id, route: '/pricing', persona, device: 'desktop', text, severity, status: 'open', at: NOW, source: `${PRICING_FILE}:${positionOf(PRICING, needle)}` });
const NOTES = [note('r1', 'mia', 'blocker', 'I could not tell which plan to pick, the page never says what Free includes.', '<h1>'), note('r2', 'leo', 'friction', 'The footnote is empty, I expected the refund terms here.', '<p class="note">'), note('r3', 'mia', 'friction', 'Two buttons look the same, I did not know which one buys.', '<a href="/signup">')];
const CHANGES = [
  { id: 1, at: `${PRICING_FILE}:8:3`, prop: 'font-size', value: '76px', scope: '', files: [PRICING_FILE], time: NOW - 90000 },
  { id: 2, at: `${PRICING_FILE}:10:3`, prop: 'padding', value: '18px', scope: '', files: [PRICING_FILE], time: NOW - 60000 },
  { id: 3, at: 'src/app.css:3:1', prop: 'color', value: '#ff6a1a', scope: '', files: ['src/app.css'], time: NOW - 30000 }
];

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

async function open(root: string, route: string) {
  const panel = await openPanel(root, DARK);
  withImpeccable(root);
  await panel.page.setViewportSize({ width: 1600, height: 1000 });
  await panel.page.waitForTimeout(SETTLE_MS);
  await panel.reply({ kind: 'app', url: panel.url, styling: panel.styling, prefs: { size: 'full', custom: { width: 1280, height: 800 }, barClosed: false, editorMode: 'design', route }, breakpoints: await breakpointsOf(root), themes: await themesOf(root) });
  await panel.page.frameLocator('[data-testid=app-frame]').locator('body').waitFor({ timeout: 60_000 });
  await panel.page.waitForTimeout(SETTLE_MS);
  await closeToast(panel.page);

  return panel;
}

const empty = await open(bare, '/');
await shoot(empty.page, '3-empty.png');
await empty.close();

const panel = await open(full, '/pricing');
const { page } = panel;
await page.evaluate((personas) => window.postMessage({ kind: 'personas', personas, unreadable: [] }, '*'), PERSONAS);
await page.evaluate((notes) => window.postMessage({ kind: 'reviews', notes }, '*'), NOTES);
await page.evaluate((changes) => window.postMessage({ kind: 'history', changes, canUndo: true, canRedo: false }, '*'), CHANGES);
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=issue-badge]').length > 0, null, { timeout: PROBE_WAIT_MS });
await page.waitForTimeout(SETTLE_MS * 2);
await page.locator('[data-mode=design]').first().click();
await page.waitForTimeout(SETTLE_MS * 2);
await page.locator('[title^="Reload"]').click();
await page.waitForTimeout(SETTLE_MS * 2);
await page.locator('[data-layer]').filter({ hasText: 'Hero' }).first().getByRole('button', { name: 'Expand' }).click();
await closeToast(page);
await page.waitForTimeout(500);
await shoot(page, '1-hub.png');

const badge = page.locator('[data-testid=problem-badge]').first();
await badge.waitFor({ timeout: 20_000 });
await badge.hover();
await page.waitForTimeout(600);
await shoot(page, '2-badge-hover.png');
await clickIn(panel, 'a[href="/signup"]');
await page.waitForTimeout(1500);
await page.locator('[data-testid=element-issues-tab]').click();
await page.locator('[data-testid=element-issue]').first().waitFor({ timeout: 10_000 });
await page.waitForTimeout(600);
await shoot(page, '5-issues-tab.png');
await page.locator('[data-testid=element-style-tab]').click();
await page.waitForTimeout(600);
await shoot(page, '4-style-tab.png');
await page.locator('[data-testid=checks-button]').click();
await page.locator('[data-testid=badges-all]').click();
await page.keyboard.press('Escape');
await page.waitForTimeout(600);
await shoot(page, '6-badges-hidden.png');
await page.locator('[data-testid=checks-button]').click();
await page.locator('[data-testid=badges-all]').click();
await page.evaluate(() => { (window as unknown as { __df: unknown[] }).__df = []; window.addEventListener('message', (e) => { if (e.data?.kind === 'design-findings') { (window as unknown as { __df: unknown[] }).__df.push({ scope: e.data.scope, state: e.data.state, n: e.data.findings.length, sel: e.data.findings.map((f: { selector: string | null; file: string | null; line: number; rule: string }) => `${f.rule}@${f.selector ?? f.file + ':' + f.line}`) }); } }); });
await page.locator('[data-testid=design-audit]').click();
await page.keyboard.press('Escape');
await page.waitForFunction(() => document.querySelectorAll('[data-testid=problem-badge]').length > 0, null, { timeout: 60_000 });
await page.waitForTimeout(SETTLE_MS * 4);
await page.waitForTimeout(15_000);
await clickIn(panel, 'h2.grad');
await page.locator('[data-testid=element-issues-tab]').click();
await page.locator('[data-testid=element-issue][data-origin=design]').first().waitFor({ timeout: 20_000 });
await page.waitForTimeout(600);
await shoot(page, '7-impeccable.png');
await clickIn(panel, 'a[href="/signup"]');
await page.locator('[data-testid=element-issues-tab]').click();
await page.waitForTimeout(2000);
await page.locator('[data-testid=element-issues-tab]').click();
await page.waitForTimeout(800);
console.log('ORIGINS', await page.locator('[data-testid=element-issue]').evaluateAll((els) => els.map((el) => el.getAttribute('data-origin'))), await page.locator('[data-testid=problem-badge]').count());
await page.locator('[data-testid=element-issue][data-origin=copy]').first().waitFor({ timeout: 20_000 });
await page.waitForTimeout(600);
await shoot(page, '8-copy.png');
await page.locator('[data-testid=element-issue][data-origin=copy] [data-testid=element-issue-text]').first().click();
await page.waitForTimeout(2500);
const written = readFileSync(join(full, PRICING_FILE), 'utf8');
console.log('copy fix written', written.includes('Start free, no card'), !written.includes('Start free — no card'));

await page.keyboard.press('Escape');
await page.locator('[aria-label="Dismiss"], [data-testid=toast-close]').first().click({ timeout: 1000 }).catch(() => undefined);
await page.waitForTimeout(1500);
await shoot(page, '9-sources-on-page.png');
await clickIn(panel, 'button.cta');
await page.locator('[data-testid=element-issues-tab]').click();
await page.locator('[data-testid=element-issue]').first().waitFor({ timeout: 20_000 });
console.log('SOURCES', await page.locator('[data-testid=issue-source]').allTextContents());
await shoot(page, '10-issues-all.png');
const chip = page.locator('[data-testid=issue-source][data-source=drift]');
if (await chip.count()) {
  await chip.click();
  await page.waitForTimeout(500);
}
await shoot(page, '11-issues-filtered.png');
console.log('page hub shots: ok');
await panel.close();
