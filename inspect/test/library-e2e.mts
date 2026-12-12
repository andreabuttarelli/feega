import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const APP = process.env.INSPECT_APP_ROOT!;
const KIND = process.env.INSPECT_APP_KIND as 'svelte' | 'react';
const SHOTS = join(homedir(), 'Documents/feega-videos/shots/2026-11-30-library-dialog');
mkdirSync(SHOTS, { recursive: true });

const TARGETS = {
  svelte: { component: 'src/lib/components/feega/Pricing.svelte', page: 'src/routes/+page.svelte', sheet: 'src/app.css', tokens: 'src/lib/components/feega/tokens.css', import: "import Pricing from '$lib/components/feega/Pricing.svelte';" },
  react: { component: 'src/components/feega/Pricing.tsx', page: 'src/App.jsx', sheet: 'src/index.css', tokens: 'src/components/feega/tokens.css', import: "import { Pricing } from './components/feega/Pricing';" }
};
const target = TARGETS[KIND];

function prepare() {
  const sheet = join(APP, target.sheet);
  if (!existsSync(sheet)) {
    writeFileSync(sheet, 'body { margin: 0; }\n');
  }
  const entry = KIND === 'svelte' ? 'src/routes/+layout.svelte' : 'src/main.jsx';
  const text = readFileSync(join(APP, entry), 'utf8');
  const line = KIND === 'svelte' ? "import '../app.css';" : "import './index.css';";
  if (!text.includes(line)) {
    writeFileSync(join(APP, entry), KIND === 'svelte' ? text.replace('let { children }', `${line}\n  let { children }`) : `${line}\n${text}`);
  }
}

const read = (path: string) => readFileSync(join(APP, path), 'utf8');
const check = (label: string, ok: boolean) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  if (!ok) {
    process.exitCode = 1;
  }
};

prepare();
const panel = await openPanel(APP);
const { page, frame } = panel;

await panel.pickAt('#title');
await page.locator('[data-testid=insert-button]').click();
await page.locator('[data-op=library]').click();
await page.locator('[data-testid=library]').waitFor();
await page.locator('[data-testid=library-item]').first().waitFor();
await page.waitForTimeout(1500);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${KIND}-${name}.png`) });
await shot('01-dialog-sections');
check('Library lists sections', (await page.locator('[data-testid=library-item]').count()) > 5);

const COLLECTION = 'library-collection';
const FILTERS = ['library-tab-component', 'library-tab-app', 'library-tab-page', `${COLLECTION}:retro-desktop`, `${COLLECTION}:glitch`, 'library-tier-pro', 'library-tier-free', `${COLLECTION}:all`, 'library-tier-all', 'library-tab-section'];
for (const [i, filter] of FILTERS.entries()) {
  const [id, option] = filter.split(':');
  if (option) {
    await page.locator(`[data-testid=${id}]`).selectOption(option);
  } else {
    await page.locator(`[data-testid=${id}]`).click();
  }
  await page.waitForTimeout(900);
  await shot(`${String(i + 2).padStart(2, '0')}-${filter.replace('library-', '').replace(':', '-')}`);
}
await page.locator('[data-theme-choice=dark]').click();
await page.waitForTimeout(900);
await shot('12-dark-previews');

await page.locator('[data-testid=library-item] [data-testid=library-open]').first().click();
await page.locator('[data-testid=library-detail]').waitFor();
await page.waitForTimeout(1200);
await shot('13-detail-dark');
await page.locator('[data-theme-choice=light]').click();
await page.waitForTimeout(900);
await shot('14-detail-light');
await page.locator('[data-testid=library-viewport-tablet]').click();
await page.waitForTimeout(900);
await shot('15-detail-tablet');
await page.locator('[data-testid=library-viewport-mobile]').click();
await page.waitForTimeout(900);
await shot('16-detail-mobile');
await page.locator('[data-testid=library-back]').click();

await page.locator('[data-testid=library-tab-page]').click();
await page.locator('[data-testid=library-item] [data-testid=library-open]').first().click();
await page.waitForTimeout(1500);
await shot('17-page-detail');
check('pages show no parts list', (await page.locator('[data-testid=library-parts]').count()) === 0);
await page.keyboard.press('Escape');
check('Esc goes back to the grid', (await page.locator('[data-testid=library-detail]').count()) === 0);

await page.locator('[data-testid=library-search]').fill('pricing');
const card = page.locator('[data-testid=library-item][data-id=pricing]');
await card.waitFor();
await page.waitForTimeout(800);
await shot('18-search');

await card.locator('[data-testid=library-insert]').click();
await frame.locator('.fl-pricing').waitFor({ timeout: 30_000 });
await page.waitForTimeout(1500);
await shot('19-inserted');

check('component file written', existsSync(join(APP, target.component)));
check('tokens.css written', existsSync(join(APP, target.tokens)));
check('import added to the page', read(target.page).includes(target.import));
check('usage added to the page', read(target.page).includes('<Pricing />'));
check('tokens imported from the global stylesheet', read(target.sheet).includes('feega/tokens.css'));
check('fonts wired', read(target.sheet).includes('fonts.googleapis.com'));
check('preview renders the item', (await frame.locator('.fl-pricing').count()) === 1);

await panel.edits.undo();
await page.waitForTimeout(1500);
check('undo removes the component file', !existsSync(join(APP, target.component)));
check('undo restores the page', !read(target.page).includes('<Pricing />') && !read(target.page).includes(target.import));
check('undo restores the stylesheet', !read(target.sheet).includes('tokens.css'));

await panel.close();
