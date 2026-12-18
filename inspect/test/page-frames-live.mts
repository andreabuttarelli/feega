import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR ?? join(tmpdir(), 'page-frames-live');
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 6000;
const IDLE_MS = 3000;
const BUDGET_MS = Number(process.env.BUDGET_MS ?? 500);
const WAIT_MS = 6000;
const POLL_MS = 16;
const HOLD_MS = 2500;
const DEVICES = ['desktop', 'tablet', 'phone'];
const PAGE = 'src/routes/+page.svelte';
const TITLE = 'Plan your launch in an afternoon';

const LANDING = fileURLToPath(new URL('../../landing', import.meta.url));
const REPO = fileURLToPath(new URL('../../', import.meta.url));
const SHARED = ['packages', 'src'];
const HERO = 'src/lib/site/home/Hero.svelte';
const LEAD = 'design your real product, not a copy of it.';
const onLanding = process.env.LANDING === '1';

const scratch = mkdtempSync(join(tmpdir(), 'page-frames-live-'));
const root = onLanding ? join(scratch, 'landing') : scratch;
mkdirSync(OUT, { recursive: true });
cpSync(onLanding ? LANDING : SITE, root, { recursive: true, filter: (from) => !from.includes('node_modules') && !from.includes('.svelte-kit') });
symlinkSync(onLanding ? join(LANDING, 'node_modules') : MODULES, join(root, 'node_modules'));
onLanding && SHARED.forEach((dir) => symlinkSync(join(REPO, dir), join(scratch, dir)));
const file = join(root, onLanding ? HERO : PAGE);
const ENTRANCE = '.title { animation: rise 0.4s ease-out both; } @keyframes rise { from { opacity: 0; transform: translateY(12px); } }';
onLanding || writeFileSync(file, readFileSync(file, 'utf8').replace('</style>', `${ENTRANCE}\n</style>`));

const panel = await openPanel(root, DARK, undefined, undefined, { opensOnFlows: true });
const { page } = panel;
await page.setViewportSize({ width: 3800, height: 1100 });
const frameOf = (device: string) => page.locator(`[data-testid=canvas-frame][data-key="/::${device}"]`);
const still = (name: string) => page.screenshot({ path: join(OUT, `${name}.png`) });

await page.locator('[data-testid=page-row]').first().waitFor({ timeout: 120_000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=page-row]').first().click();
await frameOf('tablet').waitFor({ timeout: 60_000 });
await page.mouse.move(0, 0);
for (const device of DEVICES) {
  await frameOf(device).locator('iframe.shown').waitFor({ state: 'attached', timeout: 60_000 });
}
await page.waitForTimeout(IDLE_MS);

type Probe = (doc: Document) => boolean;

const shownFrame = (device: string) => frameOf(device).locator('iframe.shown').first().contentFrame().locator('body');

const run = (device: string, script: string, probe: string): Promise<unknown> =>
  shownFrame(device)
    .evaluate((body, [script, probe]) => (new Function('doc', 'probe', script) as (doc: Document, probe: (doc: Document) => boolean) => unknown)(body.ownerDocument, new Function(`return (${probe})`)() as (doc: Document) => boolean), [script, probe])
    .catch(() => undefined);

const WATCH = `const w = doc.defaultView; w.__seen = null; const check = () => { if (w.__seen === null && probe(doc)) { w.__seen = Date.now(); } }; w.__watch?.disconnect(); w.__watch = new MutationObserver(check); w.__watch.observe(doc, { subtree: true, childList: true, characterData: true, attributes: true }); check(); return true;`;
const SEEN = `const w = doc.defaultView; return probe(doc) ? (w.__seen ?? Date.now()) : null;`;

async function timed(probe: Probe | string, act: () => Promise<number>): Promise<Record<string, number | null>> {
  const source = probe.toString();
  await Promise.all(DEVICES.map((d) => run(d, WATCH, source)));
  const t0 = await act();
  const times: Record<string, number | null> = Object.fromEntries(DEVICES.map((d) => [d, null]));
  while (Date.now() - t0 < WAIT_MS && Object.values(times).some((t) => t === null)) {
    for (const device of DEVICES) {
      const seen = times[device] === null ? await run(device, SEEN, source) : null;
      if (typeof seen === 'number') {
        times[device] = Math.max(0, seen - t0);
      }
    }
    await page.waitForTimeout(POLL_MS);
  }
  const hold = Date.now();
  while (Date.now() - hold < HOLD_MS) {
    for (const device of DEVICES) {
      if (times[device] !== null && (await run(device, SEEN, source)) === null) {
        times[device] = null;
      }
    }
    await page.waitForTimeout(POLL_MS * 4);
  }
  return times;
}

const writtenAt = async (until: (text: string) => boolean): Promise<number> => {
  const start = Date.now();
  while (!until(readFileSync(file, 'utf8')) && Date.now() - start < WAIT_MS) {
    await new Promise((r) => setTimeout(r, 5));
  }
  return Date.now();
};

const rows: { edit: string; times: Record<string, number | null> }[] = [];
const failures: string[] = [];
const check = (edit: string, times: Record<string, number | null>) => {
  rows.push({ edit, times });
  DEVICES.forEach((d) => (times[d] === null || times[d]! > BUDGET_MS) && failures.push(`${edit}: ${d} ${times[d] ?? 'never or reverted'}`));
};

const DISK_TEXT = 'Edited on disk by an agent';
if (onLanding) {
  const alone = await page.context().browser()!.newPage();
  await alone.goto(panel.url);
  await alone.waitForTimeout(IDLE_MS);
  const aloneT0 = Date.now();
  const aloneSeen = alone.waitForFunction(() => document.querySelector('[data-agent-id=hero-lead]')?.textContent?.includes('Edited on disk by an agent'), undefined, { timeout: 20_000, polling: 16 }).then(() => Date.now() - aloneT0, () => null);
  check(
    'disk',
    await timed(
      (doc) => doc.querySelector('[data-agent-id=hero-lead]')?.textContent?.includes('Edited on disk by an agent') === true,
      async () => (writeFileSync(file, readFileSync(file, 'utf8').replace(LEAD, DISK_TEXT)), Date.now())
    )
  );
  await page.waitForTimeout(800);
  await still('landing-disk');
  console.log('plain tab', await aloneSeen);
  console.log(['edit', ...DEVICES].join('\t'));
  rows.forEach((r) => console.log([r.edit, ...DEVICES.map((d) => r.times[d] ?? 'never or reverted')].join('\t')));
  console.log(failures.length === 0 ? 'PASS' : `FAIL\n${failures.join('\n')}`);
  process.exit(failures.length === 0 ? 0 : 1);
}
check(
  'disk',
  await timed(
    (doc) => doc.querySelector('#title')?.textContent?.trim() === 'Edited on disk by an agent' && Number(getComputedStyle(doc.querySelector('#title')!).opacity) > 0,
    async () => (writeFileSync(file, readFileSync(file, 'utf8').replace(TITLE, DISK_TEXT)), Date.now())
  )
);
await page.waitForTimeout(800);
await still('live-disk');
await page.waitForTimeout(IDLE_MS);

const INLINE_TEXT = 'Typed inline';
const title = frameOf('desktop').locator('iframe.shown').first().contentFrame().locator('#title');
const box = (await title.boundingBox())!;
await page.mouse.dblclick(box.x + 20, box.y + box.height / 2);
await page.waitForTimeout(400);
await page.keyboard.press('Meta+A');
await page.keyboard.type(INLINE_TEXT);
check(
  'inline text',
  await timed(
    (doc) => doc.querySelector('#title')?.textContent?.trim() === 'Typed inline',
    async () => (await page.keyboard.press('Escape'), writtenAt((text) => text.includes(INLINE_TEXT)))
  )
);
await page.waitForTimeout(800);
await still('live-inline');
await page.mouse.move(0, 0);
await page.waitForTimeout(IDLE_MS);

const before = String(await run('desktop', `return getComputedStyle(doc.querySelector('#title')).paddingLeft`, '() => true'));
await page.mouse.click(box.x + 20, box.y + box.height / 2);
await page.waitForTimeout(1500);
const field = page.locator('[data-row="padding"] input').first();
await field.waitFor({ timeout: 5000 });
await field.fill('80');
check(
  'right bar style',
  await timed(
    (doc) => getComputedStyle(doc.querySelector('#title')!).paddingLeft === '80px',
    async () => (await field.press('Enter'), writtenAt((text) => /padding[^;]*80px/.test(text)))
  )
);
await page.waitForTimeout(800);
await still('live-style');

await page.locator('[data-testid=element-changes-tab]').click().catch(() => undefined);
await page.waitForTimeout(300);
const entries = await page.locator('[data-testid=change-summary]').count().catch(() => 0);
entries < 2 && failures.push(`changes tab: ${entries} entries`);
await still('live-changes');

const CYCLES = Number(process.env.CYCLES || 10);
const padded = (px: string) => `(doc) => getComputedStyle(doc.querySelector('#title')).paddingLeft === '${px}'`;
await page.mouse.click(10, 1000);
for (let cycle = 1; cycle <= CYCLES; cycle++) {
  check(`undo ${cycle}`, await timed(padded(before), async () => (await page.keyboard.press('Meta+z'), writtenAt((text) => !/padding[^;]*80px/.test(text)))));
  check(`redo ${cycle}`, await timed(padded('80px'), async () => (await page.keyboard.press('Meta+Shift+z'), writtenAt((text) => /padding[^;]*80px/.test(text)))));
}
await still('live-undo-redo');

console.log(['edit', ...DEVICES].join('\t'));
rows.forEach((r) => console.log([r.edit, ...DEVICES.map((d) => r.times[d] ?? 'never or reverted')].join('\t')));
console.log(failures.length === 0 ? 'PASS' : `FAIL\n${failures.join('\n')}`);
process.exit(failures.length === 0 ? 0 : 1);
