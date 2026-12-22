import { cpSync, existsSync, rmSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { _electron, type Frame, type Locator, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const COMPONENT = process.env.COMPONENT ?? 'Button';
const SECOND = process.env.SECOND ?? 'Card';
const STEP = process.env.STEP ?? 'all';
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/boards');
mkdirSync(SHOTS, { recursive: true });
rmSync(join(project, '.feega/boards'), { recursive: true, force: true });
const userData = process.env.USER_DATA ?? mkdtempSync(join(tmpdir(), 'boards-comp-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

async function launch() {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  console.log('pid', app.process().pid);
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  if (!page) {
    throw new Error('no editor page');
  }
  page.on('pageerror', (error) => console.log('pageerror', error.message));
  await page.waitForTimeout(6000);
  await page.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);

  return { app, page };
}

const boardDir = () => join(project, '.feega/boards');
const boardOf = () => join(boardDir(), readdirSync(boardDir()).find((one) => existsSync(join(boardDir(), one, 'board.json')))!);
const items = () => JSON.parse(readFileSync(join(boardOf(), 'board.json'), 'utf8')).items as { id: string; kind: string; source: string; x: number; y: number; w: number; h: number }[];
const specOf = (index = 0) => JSON.parse(readFileSync(join(boardOf(), items().filter((one) => one.kind === 'component')[index].source), 'utf8')) as { file: string; export: string; width?: number; variants: { name: string; props: Record<string, unknown> }[] };

const gitStatus = () => execFileSync('git', ['status', '--porcelain'], { cwd: project, encoding: 'utf8' }).split('\n').filter((line) => line && !line.includes('.feega'));

const mounted = (page: Page, index = 0): Frame | undefined => page.frames().filter((one) => one.url().includes('__feega/mount') && one.url().includes('row=1'))[index];

async function variantBoxes(frame: Frame) {
  return frame.evaluate(() => [...document.querySelectorAll('[data-feega-variant]')].map((el) => ({ name: el.getAttribute('data-feega-variant'), html: el.querySelector('button, article, span')?.outerHTML.slice(0, 400) ?? '', rect: el.getBoundingClientRect().toJSON() })));
}

const centre = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function openBoard(page: Page) {
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();
}

async function addComponent(page: Page, name: string) {
  await page.locator('[data-testid=board-add-component]').click();
  await page.locator('[data-testid=board-component-search]').fill(name);
  const option = page.locator(`[data-testid=board-component-option][data-name=${name}]`);
  await option.waitFor({ timeout: 30000 });
  await option.click();
}

let { app, page } = await launch();

try {
  await openBoard(page);
  await page.locator('[data-testid=board-new]').click();
  await page.locator('[data-testid=board-canvas]').waitFor();
  await page.waitForTimeout(800);

  await addComponent(page, COMPONENT);
  const bar = page.locator('[data-testid=component-item-bar]');
  await bar.waitFor({ timeout: 20000 });
  check((await page.locator('[data-testid=board-component-picker]').count()) === 0, 'the picker closes after a choice');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=canvas-frame] iframe').length > 0, null, { timeout: 30000 });
  for (let i = 0; i < 40 && !items().some((one) => one.kind === 'component'); i++) {
    await page.waitForTimeout(500);
  }
  check(items().some((one) => one.kind === 'component'), 'the component is an item of the board');
  check(specOf().file.endsWith(`${COMPONENT}.tsx`) || specOf().file.includes(COMPONENT), `the item file points at the component source (${specOf().file})`);
  check((await bar.locator('[data-testid=component-source]').innerText()).includes(COMPONENT), 'the bar shows the source file');
  check((await bar.locator('[data-testid=variant-scope]').innerText()).includes('never') || (await bar.locator('[data-testid=variant-scope]').innerText()).includes('only'), 'the bar says variant props change the board only');

  let chips = await bar.locator('[data-testid=variant-chip]').count();
  for (let i = 0; i < 30 && chips < 2; i++) {
    await bar.locator('[data-testid=variant-suggest]').click();
    await page.waitForTimeout(1000);
    chips = await bar.locator('[data-testid=variant-chip]').count();
  }
  check(chips >= 6, `Suggest variants builds variants from the prop types (${chips})`);
  while ((await bar.locator('[data-testid=variant-chip]').count()) > 6) {
    await bar.locator('[data-testid=variant-remove]').click();
    await page.waitForTimeout(600);
  }
  await page.waitForTimeout(2500);
  check(specOf().variants.length === 6, `the board file holds 6 variants: ${specOf().variants.map((one) => one.name).join(', ')}`);
  const frame = mounted(page);
  const boxes = frame ? await variantBoxes(frame) : [];
  check(boxes.length === 6, `6 variants are drawn in the item (${boxes.length})`);
  check(boxes.every((one, at) => at === 0 || one.rect.x > boxes[at - 1].rect.x), 'the variants sit side by side');
  const captions = frame ? await frame.evaluate(() => [...document.querySelectorAll('[data-feega-variant]')].map((el) => el.lastElementChild?.textContent)) : [];
  check(JSON.stringify(captions) === JSON.stringify(specOf().variants.map((one) => one.name)), `each variant has its name under it (${captions.join(', ')})`);

  await addComponent(page, SECOND);
  await page.waitForTimeout(4000);
  check(items().filter((one) => one.kind === 'component').length === 2, 'a second component is on the board, independent of the first');
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(SHOTS, 'component-variants.png') });

  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(700);
  const first = page.locator('[data-testid=canvas-frame]').first();
  const firstBox = (await first.boundingBox())!;
  await page.mouse.click(firstBox.x + firstBox.width * 0.62, firstBox.y + 8);
  await page.waitForTimeout(600);
  check((await bar.count()) === 1, 'selecting the component shows the variants bar');
  const names = specOf().variants.map((one) => one.name);
  await bar.locator('[data-testid=variant-chip]').nth(4).click();
  await page.waitForTimeout(500);
  const before = frame ? await variantBoxes(frame) : [];
  const target = specOf().variants[4];
  console.log('variant', target.name, JSON.stringify(target.props));
  const flip = bar.locator('label.switch').last();
  const pick = bar.locator('select').first();
  if ((await flip.count()) > 0) {
    await flip.click();
  } else if ((await pick.count()) > 0) {
    const options = await pick.evaluate((el) => [...(el as HTMLSelectElement).options].map((o) => o.value));
    const current = await pick.inputValue();
    await pick.selectOption(options.find((one) => one !== current && one !== '') ?? options[0]);
  }
  await page.waitForTimeout(2500);
  const afterSpec = specOf();
  check(JSON.stringify(afterSpec.variants[4].props) !== JSON.stringify(target.props), `changing a prop writes the new props of that variant: ${JSON.stringify(afterSpec.variants[4].props)}`);
  check(afterSpec.variants.every((one, at) => at === 4 || names.includes(one.name)), 'the other variants keep their props');
  const after = frame ? await variantBoxes(frame) : [];
  const changed = before.map((one, at) => one.html !== after[at]?.html);
  check(changed.filter(Boolean).length === 1 && changed[4], `only the selected variant changed on screen: ${JSON.stringify(changed)}`);
  check(gitStatus().length === 0, `the app source is untouched (${gitStatus().join(' | ')})`);
  await page.screenshot({ path: join(SHOTS, 'component-variant-props.png') });

  if (STEP !== 'props') {
    const framed = page.locator('[data-testid=canvas-frame]').first();
    const at = await centre(framed);
    await page.mouse.dblclick(at.x, at.y);
    await page.waitForTimeout(1500);
    const dot = mounted(page)!.locator('.dot').nth(2);
    const dotBox = await dot.boundingBox();
    if (dotBox) {
      await page.mouse.click(dotBox.x + dotBox.width / 2, dotBox.y + dotBox.height / 2);
      await page.waitForTimeout(1500);
    }
    const scope = page.locator('[data-testid=component-inner-scope]');
    check((await scope.count()) === 1 && (await scope.innerText()).includes(specOf().file), 'selecting an element inside names the component source file');
    await page.screenshot({ path: join(SHOTS, 'component-inner-selected.png') });
    const right = page.locator('[data-testid=right-bar]');
    await right.evaluate((el) => [...el.querySelectorAll('input')].find((i) => /^#ff6a1a$/i.test(i.value))?.setAttribute('data-probe', 'colour'));
    const colour = right.locator('[data-probe=colour]');
    if ((await colour.count()) > 0) {
      await colour.click({ clickCount: 3 });
      await page.keyboard.type('#2F6BFF');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(3500);
      const changedFiles = execFileSync('git', ['diff', '--name-only'], { cwd: project, encoding: 'utf8' }).split('\n').filter(Boolean);
      const landed = changedFiles.filter((file) => /#2f6bff/i.test(readFileSync(join(project, file), 'utf8')));
      check(landed.length > 0 && landed.every((file) => file.startsWith('src/')), `a colour changed inside the component lands in the app source (${landed.join(', ')})`);
      const dots = await mounted(page)!.evaluate(() => [...document.querySelectorAll('.dot')].map((el) => getComputedStyle(el).backgroundColor));
      check(dots.length >= 6 && dots.every((one) => one === 'rgb(47, 107, 255)'), `all variants changed at once: ${JSON.stringify(dots)}`);
      await page.screenshot({ path: join(SHOTS, 'component-inner-selected.png') });
    } else {
      check(false, 'the Properties bar has a colour for the element');
    }
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  }

  await page.waitForTimeout(1500);
  await app.close();
  console.log('restart');
  ({ app, page } = await launch());
  await openBoard(page);
  await page.locator('[data-testid=board-row]').first().click();
  await page.locator('[data-testid=board-canvas]').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=canvas-frame] iframe').length > 0, null, { timeout: 30000 });
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(4000);
  const again = page.frames().filter((one) => one.url().includes('__feega/mount') && one.url().includes('row=1')).find((one) => one.url().includes('Button'));
  const restored = again ? await variantBoxes(again) : [];
  check(restored.length === 6, `after a restart the 6 variants are back (${restored.length})`);
  check(items().filter((one) => one.kind === 'component').length === 2, 'after a restart both components are still on the board');
  await page.screenshot({ path: join(SHOTS, 'component-restart.png') });

  const world = () => page.locator('[data-scale] .world').first().evaluate((el) => (el as HTMLElement).style.transform);
  const over = await centre(page.locator('[data-testid=canvas-frame]').first());
  const beforePan = await world();
  await page.mouse.move(over.x, over.y);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(300);
  check(beforePan !== (await world()), 'wheel pans with the pointer over the item');
  const mid = await world();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -160);
  await page.keyboard.up('Control');
  await page.waitForTimeout(300);
  check(mid !== (await world()), 'pinch zoom works with the pointer over the item');

  const tree = page.locator('[data-testid=board-items]');
  const treeText = await tree.innerText();
  console.log('TREE', treeText.replace(/\n+/g, ' | '));
  check(names.every((one) => treeText.includes(one)), 'the tree lists the variants under the component');
} catch (error) {
  console.log('ERROR', error);
  failures.push(String(error));
  await page.screenshot({ path: join(SHOTS, 'component-error.png') }).catch(() => undefined);
} finally {
  await app.close().catch(() => undefined);
}

console.log(failures.length ? `FAILED: ${failures.length}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
