import { rmSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('../../landing', import.meta.url));
const SETTLE_MS = 2000;
const REPLAY_MS = Number(process.env.REPLAY_MS ?? 420_000);
mkdirSync(SHOTS, { recursive: true });

const root = join(SITE, '..', 'landing-run');
rmSync(root, { recursive: true, force: true });
cpSync(SITE, root, { recursive: true, filter: (from) => !/node_modules|\.svelte-kit|\/e2e/.test(from) });
mkdirSync(join(root, 'node_modules'));
for (const n of readdirSync(join(SITE, 'node_modules'))) {
  if (n !== 'feega-source-map') symlinkSync(join(SITE, 'node_modules', n), join(root, 'node_modules', n));
}
symlinkSync(fileURLToPath(new URL('../../packages/source-map', import.meta.url)), join(root, 'node_modules/feega-source-map'));
const PHONE = { w: 390, h: 844 };
const flowsDir = join(root, '.feega/flows');
for (const n of readdirSync(flowsDir)) {
  if (!n.endsWith('.json') || ['notes.json', 'layout.json'].includes(n)) continue;
  const flow = JSON.parse(readFileSync(join(flowsDir, n), 'utf8'));
  if (process.env.PHONE_ONLY) rmSync(join(flowsDir, n));
  const slug = `${flow.slug}-phone`;
  const phone = { ...flow, name: `${flow.name} phone`, slug, viewport: PHONE, steps: flow.steps.map((s: any) => ({ ...s, rect: null, image: '' })) };
  writeFileSync(join(flowsDir, `${slug}.json`), JSON.stringify(phone, null, 2));
}
console.log('root', root);

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1800, height: 1100 });
await page.waitForTimeout(8000);
page.on('console', (m) => /feega|capture|error/i.test(m.text()) && console.log('console', m.text().slice(0, 300)));
await page.evaluate(() => window.addEventListener('message', (e) => { const d = e.data; if (d && typeof d.type === 'string' && d.type.startsWith('feega:') && (!/pointer|hover|scroll|painted|ready/.test(d.type) || (/ready/.test(d.type) && /slop/.test(String(d.path))))) console.log('feega-msg', d.type, JSON.stringify({ ...d, png: d.png ? 'png' + d.png.length : undefined }).slice(0, 300)); }));
await page.evaluate(() => {
  const orig = Window.prototype.postMessage;
  Window.prototype.postMessage = function (m: any, ...rest: any[]) {
    if (m && m.type === 'feega:replay') {
      console.log('feega-msg REPLAY', JSON.stringify(m.step));
    }
    return (orig as any).call(this, m, ...rest);
  };
});
await page.locator('[data-testid=flows-mode]').click();
await page.waitForTimeout(SETTLE_MS);

if (process.env.SWITCH) {
  const dims = () => page.locator('[data-testid=flow-snap] img').evaluateAll((imgs) => imgs.map((i) => `${(i as HTMLImageElement).naturalWidth}x${(i as HTMLImageElement).naturalHeight}`));
  const marks = () => page.locator('[data-testid=flow-row]').evaluateAll((els) => els.map((e) => e.textContent!.slice(0, 60)));
  const sizes = async () => [...new Set(await dims())];
  await page.locator('[data-testid=flows-mode-phone]').click();
  await page.waitForTimeout(1500);
  let stable = 0;
  let before = '';
  while (stable < 12) {
    const now = (await marks()).join('|');
    const busy = await page.evaluate(() => [...document.querySelectorAll('[data-testid=flow-replay]')].some((b) => b.textContent === 'Replaying…'));
    stable = !busy && now === before ? stable + 1 : 0;
    before = now;
    await page.waitForTimeout(1000);
  }
  const out: Record<string, unknown> = {};
  for (const mode of ['phone', 'desktop', 'phone', 'desktop']) {
    await page.locator(`[data-testid=flows-mode-${mode}]`).click();
    await page.waitForTimeout(2500);
    out[`${mode}-${Object.keys(out).length}`] = { rows: (await marks()).length, sizes: await sizes(), marks: await marks() };
    await page.screenshot({ path: join(SHOTS, `switch-${Object.keys(out).length}-${mode}.png`) });
  }
  console.log('SWITCH', JSON.stringify(out));
  process.exit(0);
}
const only = process.env.ONLY?.split(',');
if (process.env.ONLY) {
  for (const n of readdirSync(join(root, '.feega/flows'))) {
    if (n.endsWith('.json') && !['notes.json', 'layout.json'].includes(n) && !process.env.ONLY.split(',').includes(n.replace(/\.json$/, ''))) {
      rmSync(join(root, '.feega/flows', n));
    }
  }
}
const names = readdirSync(join(root, '.feega/flows')).filter((n) => n.endsWith('.json') && !['notes.json', 'layout.json'].includes(n));
const slugs = names.map((n) => n.replace(/\.json$/, '')).filter((slug) => !only || only.includes(slug));

const idle = () => page.evaluate(() => ![...document.querySelectorAll('[data-testid=flow-replay]')].some((b) => b.textContent === 'Replaying…'));
const marksNow = () => page.locator('[data-testid=flow-row]').evaluateAll((els) => els.map((e) => `${e.textContent}`).join('|'));
let quiet = 0;
let last = '';
const startedAt = Date.now();
while (quiet < 6 && Date.now() - startedAt < REPLAY_MS) {
  const now = await marksNow();
  quiet = (await idle()) && now === last ? quiet + 1 : 0;
  last = now;
  console.log('tick', Math.round((Date.now() - startedAt) / 1000), now.slice(0, 400));
  if (Date.now() - startedAt < 40_000) {
    await page.screenshot({ path: join(SHOTS, `tick-${Math.round((Date.now() - startedAt) / 1000)}.png`) });
  }
}
const rows: unknown[] = [];
for (const slug of slugs) {
  const flow = JSON.parse(readFileSync(join(root, `.feega/flows/${slug}.json`), 'utf8'));
  const row = page.locator('[data-testid=flow-row]', { hasText: flow.name }).first();
  const mark = await row.locator('[data-testid=flow-mark]').first().textContent().catch(() => null);
  const broken = await page.locator('[data-testid=flow-snap]').evaluateAll((els) => els.filter((e) => e.getAttribute('data-status') === 'broken').map((e) => `${e.getAttribute("data-key")} ${e.querySelector("figcaption")?.textContent}`));
  const files = existsSync(join(root, '.feega/flows', slug)) ? readdirSync(join(root, '.feega/flows', slug)).length : 0;
  rows.push({ slug, name: flow.name, steps: flow.steps.length, mark, files, broken });
  console.log(JSON.stringify(rows.at(-1)));
}

await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, 'landing-all.png') });
writeFileSync(join(SHOTS, 'landing-rows.json'), JSON.stringify(rows, null, 2));
const decoded = await page.locator('[data-testid=flow-snap] img').evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).naturalWidth > 0));
console.log('cards with a decoded picture', decoded.filter(Boolean).length, 'of', await page.locator('[data-testid=flow-snap]').count());
const first = await page.locator('[data-testid=flow-row]').first().boundingBox();
if (first) {
  await page.mouse.move(first.x + 500, first.y + 120);
  await page.keyboard.down('Control');
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(150);
  }
  await page.keyboard.up('Control');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: join(SHOTS, 'landing-zoom.png') });
}
console.log('done');
writeFileSync(join(SHOTS, 'root.txt'), root);
process.exit(0);
