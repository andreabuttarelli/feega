import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const APP = process.env.INSPECT_APP_ROOT ?? join(import.meta.dirname, 'fixtures/plugins-app');
const SHOTS = process.env.SHOTS ?? join(process.env.HOME!, 'Documents/feega-videos/plugins');
const PAGE = join(APP, 'src/App.svelte');
const SHEET = join(APP, 'src/app.css');
const PLUGIN = '[data-plugin="feega.blobs"]';
mkdirSync(SHOTS, { recursive: true });

const failures: string[] = [];
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${detail}`}`);
  if (!ok) {
    failures.push(name);
  }
};
const page_ = () => readFileSync(PAGE, 'utf8');
const sheet = () => readFileSync(SHEET, 'utf8');
const originalPage = page_();
const originalSheet = sheet();

const panel = await openPanel(APP);
const { page, frame } = panel;
const settle = (ms = 1800) => page.waitForTimeout(ms);
const shot = async (name: string) => {
  const section = page.locator(PLUGIN);
  if (await section.count()) {
    await section.scrollIntoViewIfNeeded();
  }
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const seedsOf = (text: string) => [...text.matchAll(/data-seed="(\d+)"/g)].map((m) => m[1]);
const addBlobTo = async (selector: string) => {
  await panel.pickAt(selector);
  await page.locator('[data-testid=insert-button]').click();
  await page.locator('[data-testid=add-menu] [role=menuitem]', { hasText: 'Blob' }).click();
  await settle(2500);
};
const setSlider = (control: string, value: string) =>
  page.locator(`${PLUGIN} [data-control=${control}] input[type=range]`).evaluate((input: HTMLInputElement, v: string) => {
    input.value = v;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);

try {
  await settle(2500);
  await shot('01-app');

  await addBlobTo('.hero');
  check('one inline svg is written inside the hero', (page_().match(/<svg/g) ?? []).length === 1 && page_().includes('data-blob="1"'), page_());
  check('it has a path, its own gradient and no component file', page_().includes('<path') && page_().includes('<linearGradient') && !page_().includes('import Blob'));
  check('the running page draws it', (await frame.locator('svg[data-blob] path').count()) === 1);
  await shot('02-first-blob');

  await addBlobTo('.stage');
  check('a second, separate blob is added', (page_().match(/<svg/g) ?? []).length === 2 && new Set(seedsOf(page_())).size === 2, page_());
  await shot('03-two-blobs');

  await panel.pickAt('.stage svg');
  await page.locator(PLUGIN).waitFor({ timeout: 15_000 });
  check('selecting a blob shows its controls in the Properties bar', (await page.locator(`${PLUGIN} [data-control]`).count()) > 8);
  await shot('04-selected');
  const [heroSeed, stageSeed] = seedsOf(page_());

  await page.locator(`${PLUGIN} [data-control=shuffle] button`).click();
  await settle(2500);
  const afterShuffle = seedsOf(page_());
  check('shuffle changes only the selected blob', afterShuffle[0] === heroSeed && afterShuffle[1] !== stageSeed, afterShuffle.join());
  await setSlider('points', '10');
  await settle(2500);
  check('points land in the source', page_().includes('data-points="10"') && (page_().match(/ C /g) ?? []).length >= 10);
  await setSlider('irregularity', '80');
  await settle(2500);
  check('irregularity lands', page_().includes('data-irregularity="80"'));
  await shot('05-shape');

  await page.locator(`${PLUGIN} [data-control=gradient] select`).selectOption('radial');
  await settle(2500);
  check('radial gradient is written', page_().includes('<radialGradient') && page_().includes('data-gradient="radial"'));
  await page.locator(`${PLUGIN} [data-control=stops] select`).selectOption('3');
  await settle(2500);
  check('a third colour stop appears', (page_().match(/<stop /g) ?? []).length >= 3 + 2);
  await page.locator(`${PLUGIN} [data-control=colour1] .hex`).fill('#00c2a8');
  await page.locator(`${PLUGIN} [data-control=colour1] .hex`).dispatchEvent('change');
  await settle(2500);
  check('the colour lands as a stop', page_().includes('stop-color="#00c2a8"'));
  await setSlider('angle', '40');
  await settle(2500);
  check('the angle lands', page_().includes('rotate(40 .5 .5)'));
  await shot('06-gradient');

  await page.locator(`${PLUGIN} [data-control=animation] select`).selectOption('morph');
  await settle(3000);
  check('morph writes SMIL animate', page_().includes('<animate attributeName="d"') && page_().includes('data-animation="morph"'));
  check('the stylesheet gets the reduced motion rule', sheet().includes('prefers-reduced-motion') && sheet().includes('@keyframes feega-blob-drift'), sheet());
  await shot('07-morph');
  await page.locator(`${PLUGIN} [data-control=animation] select`).selectOption('drift');
  await settle(3000);
  check('drift writes a CSS animation on a group', page_().includes('data-role="drift"') && !page_().slice(page_().indexOf('data-seed="' + stageSeed)).includes('<animate attributeName="d"') || page_().includes('animation: feega-blob-drift'));
  check('the rule is not added twice', (sheet().match(/@keyframes feega-blob-drift/g) ?? []).length === 1);
  await shot('08-drift');

  await setSlider('blur', '6');
  await settle(2500);
  check('blur is a filter, only when set', page_().includes('<feGaussianBlur stdDeviation="6"/>'));
  await shot('09-blur');

  await page.locator('button[title^="Undo"]').click();
  await settle(3000);
  check('undo reverts the last edit in one step', !page_().includes('<feGaussianBlur'));
} finally {
  copyFileSync(PAGE, join(SHOTS, 'App.final.svelte'));
  copyFileSync(SHEET, join(SHOTS, 'app.final.css'));
  await panel.close();
  writeFileSync(PAGE, originalPage);
  writeFileSync(SHEET, originalSheet);
}

if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
console.log('\nall passed');
process.exit(0);
