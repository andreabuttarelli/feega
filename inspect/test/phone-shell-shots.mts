import assert from 'node:assert/strict';
import { openPhone } from './phone-kit.mts';

const { panel, page, shot, inPage, errors, screen, tap, tapAt } = await openPhone();
const box = async (testid: string) => (await page.locator(`[data-testid="${testid}"]`).boundingBox())!;
const TARGET_PX = 44;

await shot('1-home-use');

const top = await box('phone-top');
const nav = await box('phone-nav');
const frame = await box('app-frame');
assert.equal(Math.round(frame.width), screen.width, 'the page is as wide as the phone');
const inner = await inPage().locator('html').evaluate('(() => [document.documentElement.clientWidth, window.innerWidth, document.documentElement.scrollWidth])()');
assert.equal((inner as number[])[1], screen.width, 'the page viewport is as wide as the phone');
assert.ok(frame.y >= top.y + top.height - 1, 'the page starts under the top bar');
assert.ok(nav.y + nav.height <= screen.height, 'the bar sits inside the screen');
assert.equal(await page.locator('[data-testid="right-bar"]').count(), 0, 'the right bar is not loaded');
assert.equal(await page.locator('[data-testid="toolbar"]').count(), 0, 'the desktop toolbar is not loaded');
assert.equal(await page.locator('[data-testid="layers"]').count(), 0, 'the layers are not loaded');

for (const id of ['phone-leave', 'phone-name', 'phone-mode', 'phone-tab-pages', 'phone-tab-boards', 'phone-feego', 'phone-tab-flows', 'phone-tab-more', 'share-button']) {
  const target = await box(id);
  assert.ok(target.width >= TARGET_PX - 1 && target.height >= TARGET_PX - 1, `${id} is a ${TARGET_PX} px target, got ${target.width}x${target.height}`);
}

const scrollOf = () => inPage().locator('html').evaluate(() => document.scrollingElement!.scrollTop);
const before = await scrollOf();
await inPage().locator('html').evaluate('window.scrollBy(0, 300)');
assert.ok((await scrollOf()) > before, 'the page scrolls in use mode');
await inPage().locator('html').evaluate('window.scrollTo(0, 0)');

assert.equal(await page.locator('[data-testid="phone-mode"]').getAttribute('aria-checked'), 'false', 'starts in use mode');
await tap(page.locator('[data-testid="phone-mode"]'));
assert.equal(await page.locator('[data-testid="phone-mode"]').getAttribute('aria-checked'), 'true', 'tap switches to edit');
const title = inPage().locator('#title');
const at = (await title.boundingBox())!;
await tapAt(at.x + 20, at.y + 10);
await page.waitForTimeout(1200);
assert.ok(await page.locator('[data-testid="selection"], .outline.picked').count(), 'a tap selects in edit mode');
await shot('2-edit-selected');
await tap(page.locator('[data-testid="phone-mode"]'));

const SNAP = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844"><rect width="390" height="844" fill="#e8e2d6"/><rect x="30" y="120" width="330" height="60" fill="#2a5cff"/></svg>')}`;
await page.evaluate(`window.postMessage({ kind: 'flows-cache', entries: [{ key: '/::phone', target: 'x', files: [], snap: { url: '${SNAP}', height: 844, capped: false, target: 'x' } }] }, '*')`);
await tap(page.locator('[data-testid="phone-name"]'));
await page.locator('[data-testid="phone-project"]').waitFor();
await page.locator('[data-testid="project-item"] img').first().waitFor();
await shot('3-your-project');
assert.ok((await page.locator('[data-testid="project-item"]').count()) > 0, 'pages are listed');
await page.goBack();
await page.waitForTimeout(500);
assert.equal(await page.locator('[data-testid="phone-project"]').count(), 0, 'the back gesture closes the top sheet');

await tap(page.locator('[data-testid="phone-name"]'));
await tap(page.locator('[data-testid="project-new"]'));
await page.locator('[data-testid="project-new-name"]').fill('pricing2');
await shot('3b-new-page');
await tap(page.locator('[data-testid="project-new-make"]'));
await page.locator('[data-testid="phone-name"]', { hasText: 'pricing2' }).waitFor();
assert.equal(await page.locator('[data-testid="phone-project"]').count(), 0, 'making a page closes the sheet');

await tap(page.locator('[data-testid="phone-tab-more"]'));
await page.locator('[data-testid="phone-sheet"]').waitFor();
await shot('4-more');
await page.locator('[data-testid="phone-sheet"] .body').first().evaluate((el) => el.scrollTo(0, 400));
await shot('4a-more-scrolled');
await tap(page.locator('[data-testid="more-publish"] button').first());
await shot('4a2-publish');
await page.keyboard.press('Escape');
await tap(page.locator('[data-testid="more-place-design-system"]'));
await page.waitForTimeout(1500);
await shot('4b-components');
await tap(page.locator('[data-testid="phone-tab-more"]'));
await page.locator('[data-testid="phone-sheet"]').waitFor();
await tap(page.locator('[data-testid="more-place-data"]'));
await page.waitForTimeout(1500);
await shot('4c-data');
await tap(page.locator('[data-testid="phone-tab-pages"]'));
await tap(page.locator('[data-testid="project-item"]').first());
await page.waitForTimeout(1200);
await tap(page.locator('[data-testid="phone-tab-more"]'));
await page.locator('[data-testid="phone-sheet"]').waitFor();
await tap(page.locator('[data-testid="sheet-scrim"]'), { x: 20, y: 60 });
await page.waitForTimeout(500);
assert.equal(await page.locator('[data-testid="phone-sheet"]').count(), 0, 'a tap outside closes the sheet');

await page.evaluate(`window.postMessage({ kind: 'ai-chats', chats: [] }, '*')`);
await page.evaluate(`window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Feego', role: 'Asks', provider: 'opencode', instructions: 'Help.' }] }, '*')`);
await page.waitForTimeout(500);
await tap(page.locator('[data-testid="phone-feego"]'));
await page.locator('[data-testid="phone-feego-sheet"]').waitFor();
await page.waitForTimeout(500);
const chat = (await page.locator('[data-testid="phone-feego-sheet"]').boundingBox())!;
assert.equal(Math.round(chat.width), screen.width, 'the chat sheet is as wide as the phone');
await shot('5-feego');
await page.evaluate("window.postMessage({kind: 'still-there', seconds: 42}, '*')");
await page.locator('[data-testid="still-there"]').waitFor();
await shot('6-still-there');
const stay = await page.locator('[data-testid="still-there-stay"]').boundingBox();
if (!stay || stay.height < 44) {
  throw new Error('Stay button under 44px');
}

assert.deepEqual(errors, [], 'no page errors');
await panel.close();
console.log('phone shell ok');
