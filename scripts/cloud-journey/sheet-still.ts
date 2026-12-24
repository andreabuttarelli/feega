import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { devices, webkit, type Page } from 'playwright';
import { livePage } from './browser';
import { liveReady } from './edit-kit';
import { MEMBER, authUrl, startRig } from './offline-rig';
import { framesOf, markSheet, motionOf, recordSheet, type Motion } from './sheet-frames';

const OUT = process.env.SHOTS_DIR ?? '/tmp/sheet';
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const TAP_MS = 90;
const HOLD_MS = 700;

enum Moves {
  None = 'none',
  Once = 'once',
  Free = 'free'
}

const asked = new Map<string, Moves>();

async function finger(page: Page, selector: string, at = 0.5, pressMs = TAP_MS): Promise<void> {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  await target.evaluate(
    async (el, [share, hold]) => {
      const box = el.getBoundingClientRect();
      const x = box.left + box.width * share;
      const y = box.top + box.height / 2;
      const hit = document.elementFromPoint(x, y) ?? el;
      const pointer = (name: string) => hit.dispatchEvent(new PointerEvent(name, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true, pointerId: 7 }));
      const touch = (name: string) => hit.dispatchEvent(new Event(name, { bubbles: true, cancelable: true, composed: true }));
      pointer('pointerdown');
      touch('touchstart');
      await new Promise((resolve) => setTimeout(resolve, hold));
      pointer('pointerup');
      touch('touchend');
    },
    [at, pressMs] as const
  );
  if (pressMs !== TAP_MS) {
    return;
  }
  const box = (await target.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width * at, box.y + box.height / 2);
}

async function step(page: Page, mark: string, act: () => Promise<unknown>, moves = Moves.None, wait = 3500): Promise<void> {
  asked.set(mark, moves);
  await markSheet(page, mark);
  await act().catch((error) => console.log(`${mark}: ${String(error).split('\n')[0]}`));
  await sleep(wait);
  await page.screenshot({ path: join(OUT, `${String(asked.size).padStart(2, '0')}-${mark.replace(/\W+/g, '-')}.png`) });
}

async function tapLive(page: Page, selector: string): Promise<void> {
  const box = (await livePage(page).locator(selector).first().boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

const id = (testid: string) => `[data-testid="${testid}"]`;

mkdirSync(OUT, { recursive: true });
const { state, relay, host } = await startRig();
process.on('uncaughtException', async (error) => {
  console.log(error.message, '\n', host.log().slice(-1500));
  await page.screenshot({ path: join(OUT, 'failed.png') }).catch(() => undefined);
  host.stop();
  relay.stop();
  process.exit(1);
});
const browser = await webkit.launch();
const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, hasTouch: true });
const page = await context.newPage();
await page.addInitScript('globalThis.__name = (value) => value');
page.on('pageerror', (error) => console.log('pageerror', error.message));
await page.goto(await authUrl(state, MEMBER));
await page.locator('iframe').first().waitFor({ timeout: 60_000 });
await page.getByRole('button', { name: /not now/i }).click({ timeout: 4000 }).catch(() => undefined);
await liveReady(page);
await sleep(4000);
await page.getByTestId('phone-mode').click();
await sleep(500);
await recordSheet(page);

await step(page, 'open on heading', () => tapLive(page, 'h1'), Moves.Free);
await step(page, 'open another', () => tapLive(page, 'button'));
await step(page, 'back to heading', () => tapLive(page, 'h1'));
await step(page, 'grip tap', () => finger(page, id('phone-element-grip')));
await step(page, 'colour panel', () => finger(page, id('phone-tile-colour')), Moves.Once, 1000);
await step(page, 'tap colour square', () => finger(page, `${id('phone-control')} .square`, 0.8));
await step(page, 'answer if asked', () => page.getByTestId('phone-asking-all').tap({ timeout: 1500 }));
await step(page, 'tap swatch', () => finger(page, `${id('phone-control')} .swatches .chip`));
await step(page, 'answer swatch', () => page.getByTestId('phone-asking-all').tap({ timeout: 1500 }));
await step(page, 'colour back', () => finger(page, id('phone-back')), Moves.Once, 1000);
await step(page, 'text panel', () => finger(page, id('phone-tile-text')), Moves.Once, 1000);
await step(page, 'tap pill', () => finger(page, id('phone-choice-300')));
await step(page, 'answer pill', () => page.getByTestId('phone-asking-all').tap({ timeout: 1500 }));
await step(page, 'tap slider', () => finger(page, id('phone-range-font-size'), 0.4));
await step(page, 'hold slider', () => finger(page, id('phone-range-font-size'), 0.4, HOLD_MS));
await step(page, 'focus number', () => finger(page, `${id('phone-control')} [data-row="font-size"] input[type=text], ${id('phone-control')} [data-row="font-size"] input:not([type=range])`), Moves.None, 1000);
await step(page, 'type and enter', async () => (await page.keyboard.press('Meta+a'), await page.keyboard.type('41'), await page.keyboard.press('Enter')));
await step(page, 'pull tall', async () => {
  const box = (await page.getByTestId('phone-element-grip').boundingBox())!;
  await page.mouse.move(195, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(195, box.y - 100, { steps: 8 });
  await page.mouse.up();
}, Moves.Once);
await step(page, 'open space fold', async () => (await finger(page, id('phone-fold-space')), await page.locator('[data-testid="phone-element"] .body').evaluate((el) => void (el.scrollTop = 300))), Moves.None, 1200);
await step(page, 'slider in tall', () => finger(page, `${id('phone-more-list')} ${id('phone-range-margin-all')}`, 0.2));
const rewrite = (file: string, change: (text: string) => string) => {
  const path = join(state.project, file);
  writeFileSync(path, change(readFileSync(path, 'utf8')));
};
await step(page, 'answer tall', () => page.getByTestId('phone-asking-all').tap({ timeout: 1500 }));
await step(page, 'css hot update', async () => rewrite('src/App.css', (text) => `${text}\n.later { color: red; }\n`));
await step(page, 'script hot update', async () => rewrite('src/App.jsx', (text) => text.replace('Learn React', 'Learn more React')));
await step(page, 'line moves', async () => rewrite('src/App.jsx', (text) => text.replace('<header', '<i hidden />\n      <header')));
await step(page, 'whole reload', async () => rewrite('index.html', (text) => text.replace('</title>', ' </title>')), Moves.None, 6000);
const frames = await framesOf(page);
writeFileSync(join(OUT, 'frames.json'), JSON.stringify(frames));
const motions = [...asked.keys()].map((mark) => motionOf(frames, mark));
console.table(motions.map((motion) => ({ ...motion, heights: motion.heights.join(' '), panels: motion.panels.join('|') })));

const TOPS: Record<Moves, number> = { [Moves.None]: 0, [Moves.Once]: 1, [Moves.Free]: Number.MAX_SAFE_INTEGER };
const HIDING = new Set(['hold slider']);

const faultsOf = (motion: Motion): string[] => {
  const moves = asked.get(motion.mark)!;
  const free = moves === Moves.Free;

  return [
    !free && motion.gone > 0 && `gone for ${motion.gone} frames`,
    !free && motion.mounts > 0 && `mounted ${motion.mounts} times`,
    !HIDING.has(motion.mark) && motion.hidden > 0 && `hidden for ${motion.hidden} frames`,
    motion.tops > TOPS[moves] && `moved in ${motion.tops} frames over ${motion.travel} px`,
    motion.scrollLost > 0 && 'lost its scroll'
  ].filter((fault): fault is string => Boolean(fault));
};

const faults = motions.flatMap((motion) => faultsOf(motion).map((fault) => `${motion.mark}: ${fault}`));
console.log(faults.length === 0 ? 'SHEET STILL: every step' : `SHEET MOVES:\n${faults.join('\n')}`);
await browser.close();
host.stop();
relay.stop();
process.exit(faults.length === 0 ? 0 : 1);
