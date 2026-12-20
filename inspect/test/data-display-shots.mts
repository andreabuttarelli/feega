import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/data-display');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

const root = join(realpathSync(mkdtempSync(join(tmpdir(), 'data-display-'))), 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
mkdirSync(join(root, 'content'), { recursive: true });
mkdirSync(join(root, '.feega/views'), { recursive: true });

const rows = [
  { id: 1, task: 'Ship the changelog', owner: 'Ada Lovelace', status: 'doing', budget: 1250, due: '2026-12-24', progress: 0.65, link: 'https://feega.app/changelog' },
  { id: 2, task: 'Record the demo', owner: 'Bo Chen', status: 'todo', budget: 400, due: '2027-01-08', progress: 0.1, link: 'https://feega.app/demo' },
  { id: 3, task: 'Answer support', owner: 'Cy Park', status: 'done', budget: 90.5, due: '2026-12-18', progress: 1, link: 'javascript:alert(1)' },
  { id: 4, task: 'Fix the pricing page', owner: 'Dee Ruiz', status: 'blocked', budget: 2300, due: '2026-12-30', progress: 0.3, link: 'https://feega.app/pricing' }
];
writeFileSync(join(root, 'content/tasks.json'), JSON.stringify(rows, null, 2));
writeFileSync(
  join(root, '.feega/views/tasks.json'),
  JSON.stringify({
    title: 'Launch tasks',
    blocks: [
      {
        kind: 'table',
        title: 'Tasks',
        source: { kind: 'file', path: 'content/tasks.json', format: 'json' },
        columns: ['task', 'owner', 'status', 'budget', 'due', 'progress', 'link'],
        display: {
          owner: { kind: 'avatar' },
          status: { kind: 'enum', values: { todo: { label: 'To do', color: 'gray' }, doing: { label: 'Doing', color: 'blue' }, done: { label: 'Done', color: 'green' }, blocked: { label: 'Blocked', color: 'red' } } },
          budget: { kind: 'currency', code: 'EUR' },
          due: { kind: 'date' },
          progress: { kind: 'progress' },
          link: { kind: 'link', label: 'Open' }
        }
      }
    ]
  })
);

const panel = await openPanel(root, DARK);
const { page } = panel;

try {
  await page.waitForTimeout(SETTLE_MS);
  await page.locator('[data-testid=data-mode]').click();
  await page.locator('[data-testid=data-view-item]', { hasText: 'Launch tasks' }).click();
  await page.locator('[data-testid=cell-chip]').first().waitFor();
  assert.equal(await page.locator('[data-testid=cell-chip]').count(), 4);
  assert.equal(await page.locator('[data-testid=cell-link]').count(), 3, 'the javascript link is plain text');
  await page.screenshot({ path: join(SHOTS, 'table-display.png') });
} finally {
  await panel.close();
}
process.exit(0);
