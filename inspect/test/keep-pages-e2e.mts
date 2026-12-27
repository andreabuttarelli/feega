import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LAYOUT_CHAT = '1';
process.env.DSF ??= '2';
process.env.CHROME_ARGS ??= '--force-device-scale-factor=2';
process.env.PANEL_PORT ??= '6153';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'keep-home-'));

const SETTLE_MS = 1500;
const START_MS = 60_000;
const STEP_MS = 15_000;
const ONLY = process.env.ONLY ?? '';
const APP = process.env.APP ?? 'sveltekit-css';
const FOCUS_AT = process.env.FOCUS_AT ?? '#benefits h3';
const TYPED = 'typed by hand';
const SCROLLED_PX = 240;
const SWITCHES = 20;
const HEAP_GROWTH_MB = 15;
const HIDDEN_TICKS_PER_S = 5;
const FOCUS_BACK_MS = 1000;
const KINDS = (process.env.KINDS ?? 'changes,data,design system,flows,boards').split(',');

const SHOWS_OTHER_PAGES = new Set(['design system', 'flows']);

const root = mkdtempSync(join(tmpdir(), 'keep-app-'));
cpSync(fileURLToPath(new URL(`./fixtures/${APP}`, import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
const PAGE = join(root, 'src/routes/+page.svelte');
existsSync(PAGE) && appendFileSync(PAGE, '\n<input id="kept" /><p id="disk">before</p><div style="height:3000px"></div>\n');
const PROPS_AT = join(root, 'src/App.tsx');
process.env.LONG_PROP && writeFileSync(PROPS_AT, readFileSync(PROPS_AT, 'utf8').replace('"Everything a small team needs."', `"${'word '.repeat(Number(process.env.LONG_PROP))}"`));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', 'src', 'package.json');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const { ToView } = await import('../src/messages.ts');
const { breakpointsOf } = await import('../src/host/breakpoints.ts');
const { openPanel } = await import('./harness.mts');
const panel = await openPanel(root);
const { page } = panel;
page.setDefaultTimeout(STEP_MS);
page.on('pageerror', (error) => console.log('pageerror', error.message.slice(0, 200)));
const settle = (ms = SETTLE_MS) => page.waitForTimeout(ms);
const at = (id: string) => page.locator(`[data-testid=${id}]`).first();
const failures: string[] = [];
const loads: string[] = [];
page.on('response', (response) => {
  const request = response.request();
  if (request.resourceType() === 'document' && request.frame() !== page.mainFrame()) {
    loads.push(`${response.status()} ${new URL(response.url()).pathname}`);
  }
});
const taken = () => loads.splice(0);

async function check(name: string, run: () => Promise<void>) {
  if (!name.startsWith(ONLY)) {
    return;
  }
  try {
    await run();
    console.log('ok', name);
  } catch (error) {
    failures.push(name);
    console.log('FAIL', name, (error as Error).message.replace(/\s+/g, ' ').slice(0, 500));
    process.env.SHOTS_DIR && (await page.screenshot({ path: join(process.env.SHOTS_DIR, `${name.replace(/\W+/g, '-')}.png`) }));
  }
}

const cards = page.locator('[data-testid=pages-canvas] [data-testid=canvas-frame] iframe[data-ready=true]');
const app = () => cards.first().contentFrame();
const pageTab = page.locator('[data-testid=tab]').first();
const cardShown = () =>
  page.waitForFunction(() => {
    const frame = document.querySelector<HTMLElement>('[data-testid=pages-canvas] [data-testid=canvas-frame] iframe[data-ready=true]');
    return frame !== null && frame.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  });

async function openTab(kind: string) {
  await at('tab-plus').click();
  await page.locator(`[data-testid=tab-kind][data-kind="${kind}"]`).click();
  await settle();
}

async function backToPage() {
  const since = Date.now();
  await pageTab.click();
  await cardShown();
  const took = Date.now() - since;
  await settle();

  return took;
}

const markPage = () =>
  app().locator('#kept').evaluate((input, { typed, scrolled }) => {
    (input as HTMLInputElement).value = typed;
    scrollTo(0, scrolled);
    const seen = { ticks: 0 };
    Object.assign(window, { seen });
    const tick = () => (seen.ticks++, requestAnimationFrame(tick));
    tick();
  }, { typed: TYPED, scrolled: SCROLLED_PX });
const heldPage = () => app().locator('#kept').evaluate((input) => ({ typed: (input as HTMLInputElement).value, scrolled: Math.round(scrollY) }));
const ticks = async () => (await Promise.all(page.frames().map((frame) => frame.evaluate(() => (window as unknown as { seen?: { ticks: number } }).seen?.ticks ?? 0).catch(() => 0)))).reduce((sum, one) => sum + one, 0);

await cards.first().waitFor({ state: 'attached', timeout: START_MS });
await settle(3000);

for (const kind of KINDS) {
  await check(`keep: the page survives a visit to ${kind}`, async () => {
    await markPage();
    const awake = await ticks();
    await settle(500);
    assert.ok((await ticks()) - awake > HIDDEN_TICKS_PER_S, 'the visible page paints');
    const before = await heldPage();
    taken();
    await openTab(kind);
    const left = taken();
    const resting = await ticks();
    await settle(1000);
    const spent = (await ticks()) - resting;
    const took = await backToPage();
    const back = taken();
    console.log(kind, JSON.stringify({ left, back, took, ticksPerSecond: spent }));
    assert.deepEqual({ left: SHOWS_OTHER_PAGES.has(kind) ? [] : left, back }, { left: [], back: [] });
    assert.deepEqual(await heldPage(), before);
    assert.equal(before.typed, TYPED);
    assert.ok(spent <= HIDDEN_TICKS_PER_S, `${spent} frames painted while hidden`);
  });
}

await check('disk: a page changed while hidden is current on return', async () => {
  await openTab('changes');
  writeFileSync(PAGE, readFileSync(PAGE, 'utf8').replace('>before<', '>after<'));
  await settle(2500);
  await backToPage();
  assert.equal(await app().locator('#disk').innerText(), 'after');
});

const shownRoute = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-testid=pages-canvas] [data-key] iframe[data-ready=true]')].filter((frame) => frame.checkVisibility({ visibilityProperty: true })).map((frame) => frame.closest('[data-key]')!.getAttribute('data-key')!.split('::')[0]));
const documents = () => page.frames().length;

await check('memory: twenty visits leave no frames and no heap behind', async () => {
  const cdp = await page.context().newCDPSession(page);
  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    return (await cdp.send('Runtime.getHeapUsage')).usedSize / 2 ** 20;
  };
  const visit = async () => {
    await page.locator('[data-testid=tab][data-kind=changes], [data-testid=tab]').last().click();
    await settle(150);
    await pageTab.click();
    await cardShown();
  };
  await openTab('changes');
  await backToPage();
  await visit();
  const before = { heap: await heap(), frames: documents() };
  taken();
  for (let turn = 0; turn < SWITCHES; turn++) {
    await visit();
  }
  const after = { heap: await heap(), frames: documents() };
  console.log('memory', JSON.stringify({ before, after, loads: taken() }));
  assert.equal(after.frames, before.frames);
  assert.ok(after.heap - before.heap < HEAP_GROWTH_MB);
});

await check('page: another page tab shows its own page after a visit elsewhere', async () => {
  await at('tab-plus').click();
  await at('tab-search-all').fill('about');
  await at('tab-found').click();
  await settle(3000);
  const about = await shownRoute();
  assert.ok(about.length > 0 && about.every((route) => route === '/about'), JSON.stringify(about));
  const tab = page.locator('[data-testid=tab][aria-selected=true]');
  const id = await tab.innerText();
  await openTab('changes');
  taken();
  await page.locator('[data-testid=tab]').filter({ hasText: id }).first().click();
  await settle();
  assert.deepEqual([...new Set(await shownRoute())], ['/about']);
  assert.deepEqual(taken(), []);
  await openTab('changes');
  await backToPage();
  await settle(2000);
  assert.deepEqual([...new Set(await shownRoute())], ['/']);
});

await check('focus: the component is there again at once', async () => {
  await pageTab.click();
  await at('pill-edit').click();
  await settle();
  const frame = cards.first();
  await app().locator(FOCUS_AT).first().evaluate((node) => node.scrollIntoView({ block: 'start' }));
  await settle();
  const box = (await frame.boundingBox())!;
  const spot = await app().locator(FOCUS_AT).first().evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { x: rect.x + 20, y: rect.y + rect.height / 2, width: innerWidth };
  });
  const scale = box.width / spot.width;
  await page.mouse.click(box.x + spot.x * scale, box.y + spot.y * scale);
  await at('phone-element').waitFor();
  const component = page.locator('[data-testid=app-frame]').contentFrame().locator('html > iframe').contentFrame().locator('body *:visible').filter({ hasText: /\w/ }).first();
  const words = () => page.locator('[data-testid=app-frame]').contentFrame().locator('html > iframe').contentFrame().locator('body').innerText().then((text) => text.replace(/\s+/g, ' ').slice(0, 80), (error) => String(error).slice(0, 80));
  const timed = async (go: () => Promise<void>) => {
    const since = Date.now();
    await go();
    await page.locator('[data-testid=app-frame]').waitFor();
    await component.waitFor({ timeout: START_MS });
    const seen = Date.now() - since;
    await at('phone-element').waitFor({ timeout: START_MS });

    return { seen, picked: Date.now() - since };
  };
  taken();
  const first = await timed(() => at('focus-component').click());
  await settle(3000);
  const entered = taken();
  console.log('focus first', JSON.stringify({ ...first, loads: entered, words: await words() }));
  assert.ok(entered.every((load) => load.startsWith('200')), entered.join());
  await backToPage();
  console.log('page back', JSON.stringify(taken()));
  const again = await timed(() => at('tab-focus').click());
  await settle(3000);
  const back = taken();
  console.log('focus again', JSON.stringify({ ...again, loads: back, words: await words() }));
  assert.deepEqual(back, []);
  await page.locator('.overlay[role=presentation]').waitFor();
  assert.ok(again.picked < FOCUS_BACK_MS, `${again.picked} ms`);
});

const opened = async (project: string, generation: number) => {
  const url = await cards.first().evaluate((frame) => new URL((frame as HTMLIFrameElement).src).origin);
  await panel.reply({ kind: ToView.App, url, project, generation, styling: panel.styling, prefs: { editorMode: 'design' }, breakpoints: await breakpointsOf(root), themes: [], scales: null } as never);
  await settle(3000);
};

await check('branch: a restarted server reloads the hidden page', async () => {
  await opened('kept', 2);
  await openTab('changes');
  await markPage();
  taken();
  await opened('kept', 3);
  console.log('hidden', JSON.stringify(taken()));
  assert.notEqual((await heldPage()).typed, TYPED);
  await markPage();
  await backToPage();
  console.log('back', JSON.stringify(taken()));
  assert.equal((await heldPage()).typed, TYPED);
});

await check('project: another project drops the hidden page', async () => {
  await openTab('changes');
  await markPage();
  await opened('other', 3);
  await backToPage();
  await cards.first().waitFor();
  assert.deepEqual([...new Set(await shownRoute())], ['/']);
  assert.notEqual((await heldPage()).typed, TYPED);
});

await panel.close();
process.exit(failures.length ? 1 : 0);
