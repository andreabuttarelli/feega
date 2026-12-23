import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { ToView } from '../src/messages.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const WIDTHS = [1440, 390];
const HEIGHT = 900;
const SETTLE_MS = 600;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'carry-shots-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const none = { consent: 'on', ask: null, offer: null, brought: null, notice: null };
const FIRST_TIME = 'Feega can keep a copy of your work on your GitHub, so you can carry on from Cloud or your phone. Your files are never touched, and files with secrets stay on this computer.';
const BOARD = '.feega/boards/home/board.json';
const PAGE_LOAD_MS = 60_000;

const states: Record<string, object> = {
  '1-first-time': { ...none, consent: 'unasked', ask: FIRST_TIME },
  '2-offer': {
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
        { kind: 'board', name: 'home', label: 'home, board', path: BOARD }
      ]
    }
  },
  '3-done-undo': { ...none, brought: { from: 'Cloud', sentences: [], undoRef: 'refs/feega/undo/1', clashes: [] } },
  '4-clash': {
    ...none,
    brought: {
      from: 'Cloud',
      sentences: [],
      undoRef: 'refs/feega/undo/1',
      clashes: [{ path: 'src/routes/+page.svelte', copy: 'src/routes/+page.from-cloud.svelte', name: 'home', here: { at: 'today 14:10', lines: ['Pricing', 'One plan for every studio.'] }, there: { at: 'Tuesday 18:40', lines: ['Plans', 'One plan for every team.'] } }]
    }
  },
  '5-refused': { ...none, notice: { code: 'no-write', message: "GitHub won't let Feega keep a copy of your work yet. Allow it on GitHub and it carries on by itself.", fixUrl: 'https://github.com/apps/feega/installations/new' } }
};

const panel = await openPanel(root);
const { page } = panel;
await page.evaluate((kind) => window.postMessage({ kind, ok: true }, '*'), ToView.Edited);
await page.getByText('Waiting for the page to load').waitFor({ state: 'hidden', timeout: PAGE_LOAD_MS }).catch(() => undefined);

for (const width of WIDTHS) {
  await page.setViewportSize({ width, height: HEIGHT });
  for (const [name, view] of Object.entries(states)) {
    await page.evaluate(([kind, carry]) => window.postMessage({ kind, view: carry }, '*'), [ToView.Carry, view] as const);
    await page.locator('[data-testid="carry"]').waitFor();
    if (name === '2-offer') {
      await page.locator('[data-testid="carry"] summary').click();
      await page.locator('[data-testid="carry-files"]').waitFor();
    }
    await page.waitForTimeout(SETTLE_MS);
    await page.screenshot({ path: join(SHOTS, `${name}-${width}.png`) });
    const box = await page.locator('[data-testid="carry"]').boundingBox();
    assert.ok(box, `${name} is drawn`);
    assert.ok(box.x >= 0 && box.x + box.width <= width + 1, `${name} stays inside ${width}px: ${JSON.stringify(box)}`);
    await page.evaluate((kind) => window.postMessage({ kind, view: { consent: 'on', ask: null, offer: null, brought: null, notice: null } }, '*'), ToView.Carry);
    await page.waitForTimeout(200);
  }
}
console.log('ok carry shots');
await panel.close();
process.exit(0);
