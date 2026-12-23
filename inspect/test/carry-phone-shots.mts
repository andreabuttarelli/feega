import assert from 'node:assert/strict';
import { ToView } from '../src/messages.ts';
import { openPhone } from './phone-kit.mts';

const { panel, page, shot, screen, tap } = await openPhone();
const TARGET_PX = 44;
const MARGIN_PX = 4;
const none = { consent: 'on', ask: null, offer: null, brought: null, notice: null };
const FIRST_TIME = 'Feega can keep a copy of your work on your GitHub, so you can carry on from Cloud or your phone. Your files are never touched, and files with secrets stay on this computer.';
const SIDE = { at: 'today 14:10', lines: ['Pricing', 'One plan for every studio.'] };

const offer = {
  ...none,
  offer: {
    from: 'Cloud',
    atMs: 0,
    when: 'Tuesday',
    summary: '3 pages and a board',
    paths: [],
    others: 2,
    names: [
      { kind: 'page', name: 'home', label: 'home', path: 'src/routes/+page.svelte' },
      { kind: 'page', name: 'pricing', label: 'pricing', path: 'src/routes/pricing/+page.svelte' },
      { kind: 'page', name: 'about', label: 'about', path: 'src/routes/about/+page.svelte' },
      { kind: 'board', name: 'home', label: 'home, board', path: '.feega/boards/home/board.json' }
    ]
  }
};
const clash = { ...none, brought: { from: 'Cloud', sentences: [], undoRef: 'u', clashes: [{ path: 'a', copy: 'b', name: 'home', here: SIDE, there: { at: 'Tuesday 18:40', lines: ['Plans', 'One plan for every team.'] } }] } };
const brought = { ...none, brought: { from: 'Cloud', sentences: [], undoRef: 'u', clashes: [] } };
const first = { ...none, consent: 'unasked', ask: FIRST_TIME };

const send = (view: object) => page.evaluate(([kind, carry]) => window.postMessage({ kind, view: carry }, '*'), [ToView.Carry, view] as const);
const box = async (testid: string) => (await page.locator(`[data-testid="${testid}"]`).boundingBox())!;
const sheet = page.locator('[data-testid="phone-carry"]');
const WAIT_MS = 800;

async function buttonsAreBig(scope: string) {
  const buttons = page.locator(`${scope} button:visible`);
  const count = await buttons.count();
  let lastBottom = -1;
  for (let i = 0; i < count; i++) {
    const one = (await buttons.nth(i).boundingBox())!;
    assert.ok(one.height >= TARGET_PX - 1 && one.width >= TARGET_PX - 1, `button ${i} is a 44 px target, got ${one.width}x${one.height}`);
    assert.ok(one.y >= lastBottom - 1 || scope.includes('note'), `button ${i} sits under the one before`);
    lastBottom = one.y + one.height;
  }
}

await send(first);
await sheet.waitFor();
await shot('1-first-time');
const keep = await box('carry-keep-copy');
assert.ok(keep.width >= screen.width - 60, 'the button spans the sheet');
await buttonsAreBig('[data-testid="phone-carry"] [data-testid^="carry-"]');
await tap(page.locator('[data-testid="carry-not-now"]'));
await page.waitForTimeout(WAIT_MS);
assert.equal(await sheet.count(), 0, 'not now closes the sheet');

await send(offer);
await sheet.waitFor();
await page.locator('[data-testid="phone-carry"] summary').click();
await shot('2-offer');
await page.goBack();
await page.waitForTimeout(WAIT_MS);
assert.equal(await sheet.count(), 0, 'the back gesture is not now');
await page.waitForTimeout(WAIT_MS);
assert.equal(await sheet.count(), 0, 'and it does not come back by itself');

await send(none);
await send(clash);
await sheet.waitFor();
await shot('3-clash');
const here = await box('carry-keep-here');
const there = await box('carry-keep-there');
assert.ok(there.y > here.y + here.height - 1, 'the clash cards are stacked');
await send(none);
await page.waitForTimeout(WAIT_MS);

await send(brought);
await page.locator('[data-testid="phone-carry-note"]').waitFor();
await shot('4-brought-note');
const note = await box('phone-carry-note');
const nav = await box('phone-nav');
assert.ok(note.y + note.height <= nav.y + MARGIN_PX, 'the note does not cover the bar');
const undo = await box('carry-undo');
assert.ok(undo.height >= TARGET_PX - 1, 'undo is a 44 px target');
await send(none);

await tap(page.locator('[data-testid="phone-tab-more"]'));
await page.locator('[data-testid="phone-sheet"]').waitFor();
await send(offer);
await page.waitForTimeout(WAIT_MS);
assert.equal(await sheet.count(), 0, 'it waits while another sheet is open');
await tap(page.locator('[data-testid="sheet-scrim"]'), { x: 20, y: 60 });
await sheet.waitFor();
await shot('5-after-other-sheet');
await page.goBack();
await page.waitForTimeout(WAIT_MS);
await send(none);

await tap(page.locator('[data-testid="phone-mode"]'));
await send(offer);
await page.waitForTimeout(WAIT_MS);
assert.equal(await sheet.count(), 0, 'it waits while the person edits');
await tap(page.locator('[data-testid="phone-mode"]'));
await sheet.waitFor();

console.log('ok carry phone');
await panel.close();
process.exit(0);
