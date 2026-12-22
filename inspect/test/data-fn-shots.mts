import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const LANDING = join(REPO, 'landing');
const DATA = join(LANDING, 'sample-data');
const VIEWS = join(LANDING, '.feega/views');
const NAV = join(LANDING, '.feega/nav.json');
const FILES = ['fnnotes.json', 'fnnotes.functions.mjs', 'fnnotes.log.jsonl'].map((name) => join(VIEWS, name));
const STORE = 'sample-data/fn-notes.json';

const functions = `import { readFile, writeFile } from 'node:fs/promises';

const FILE = '${STORE}';
const load = async () => JSON.parse(await readFile(FILE, 'utf8'));
const save = (rows) => writeFile(FILE, JSON.stringify(rows, null, 2));

export async function list() {
  return load();
}

export async function update(key, patch) {
  const rows = await load();
  Object.assign(rows.find((row) => row.id === key.id), patch);
  await save(rows);
}

export async function create(row) {
  const rows = await load();
  await save([...rows, { id: Math.max(0, ...rows.map((r) => r.id)) + 1, ...row }]);
}

export async function remove(key) {
  await save((await load()).filter((row) => row.id !== key.id));
}
`;

const view = {
  title: 'Launch notes',
  description: 'Rows served by functions the agent wrote for this project',
  functions: { args: { update: ['object', 'object'] } },
  blocks: [
    {
      kind: 'table',
      title: 'Notes',
      source: { fn: 'list' },
      columns: ['id', 'title', 'owner', 'status'],
      writable: { key: ['id'], columns: ['title', 'owner', 'status'], ops: ['update', 'create', 'remove'] }
    }
  ]
};

const rows = [
  { id: 1, title: 'Ship the changelog', owner: 'Ada', status: 'doing' },
  { id: 2, title: 'Record the demo', owner: 'Bo', status: 'todo' },
  { id: 3, title: 'Answer support', owner: 'Cy', status: 'done' },
  { id: 4, title: 'Fix the pricing page', owner: 'Ada', status: 'todo' }
];

mkdirSync(DATA, { recursive: true });
mkdirSync(VIEWS, { recursive: true });
writeFileSync(join(LANDING, STORE), JSON.stringify(rows, null, 2));
writeFileSync(join(VIEWS, 'fnnotes.json'), JSON.stringify(view, null, 2));
writeFileSync(join(VIEWS, 'fnnotes.functions.mjs'), functions);
writeFileSync(NAV, JSON.stringify({ pins: [{ target: { kind: 'view', id: 'fnnotes' }, label: 'Launch notes', icon: 'table' }], views: ['fnnotes'] }));

const theme = process.env.LIGHT ? 'light' : 'dark';
const shot = (name: string) => join(SHOTS, `${name}-${theme}.png`);
mkdirSync(SHOTS, { recursive: true });

process.env.DATA_FENCE = REPO;
const panel = await openPanel(LANDING, process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;

try {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(2500);
  await page.getByText('skip', { exact: true }).click({ timeout: 3000 }).catch(() => undefined);
  await page.locator('[data-testid=pin-view-fnnotes]').click();
  await page.locator('[data-testid=dashboard-view]').waitFor();
  await page.locator('[data-testid=fn-approval]').waitFor();
  assert.equal(await page.locator('[data-testid=cell-editable]').count(), 0, 'nothing is drawn or run before approval');
  await page.screenshot({ path: shot('1-approval') });

  await page.locator('[data-testid=fn-approve]').click();
  await page.locator('[data-testid=cell-editable]').first().waitFor();
  assert.equal(await page.locator('[data-testid=fn-approval]').count(), 0);
  await page.locator('[data-testid=cell-editable]').first().click();
  const input = page.locator('[data-testid=cell-input]');
  await input.fill('Record the launch demo');
  await page.screenshot({ path: shot('2-inline-edit') });

  await input.press('Enter');
  await page.locator('[data-testid=action-dialog]').waitFor();
  assert.match((await page.locator('[data-testid=action-target]').textContent()) ?? '', /update\(\) in \.feega\/views\/fnnotes\.functions\.mjs/);
  assert.match((await page.locator('[data-testid=action-payload]').textContent()) ?? '', /"title": "Record the launch demo"/);
  await page.screenshot({ path: shot('3-confirm-preview-off') });

  await page.locator('[data-testid=action-enable]').click();
  await page.locator('[data-testid=action-confirm]').waitFor();
  await page.screenshot({ path: shot('4-confirm-preview-on') });

  await page.locator('[data-testid=action-confirm]').click();
  await page.locator('[data-testid=action-note]').waitFor();
  await page.waitForTimeout(600);
  assert.match((await page.locator('[data-testid=block-table]').textContent()) ?? '', /Record the launch demo/);
  await page.screenshot({ path: shot('5-after-edit') });
} finally {
  await panel.close();
  rmSync(join(LANDING, STORE), { force: true });
  rmSync(DATA, { recursive: true, force: true });
  FILES.forEach((file) => rmSync(file, { force: true }));
  rmSync(NAV, { force: true });
}
process.exit(0);
