import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/data-markdown');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

const root = join(realpathSync(mkdtempSync(join(tmpdir(), 'data-markdown-'))), 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
mkdirSync(join(root, 'content/posts'), { recursive: true });
mkdirSync(join(root, '.feega/views'), { recursive: true });

const posts = [
  ['hello-world', 'Hello world', 'Ada Lovelace', 'false'],
  ['launch-notes', 'Launch notes', 'Bo Chen', 'true'],
  ['pricing-update', 'Pricing update', 'Cy Park', 'true']
];
for (const [slug, title, author, draft] of posts) {
  writeFileSync(join(root, `content/posts/${slug}.md`), `---\ntitle: ${title}\nauthor: ${author}\ndraft: ${draft}\nseo_keywords:\n  - feega\n---\n\n# ${title}\n\nBody that stays exactly as written.\n`);
}
writeFileSync(
  join(root, '.feega/views/posts.json'),
  JSON.stringify({
    title: 'Blog posts',
    blocks: [
      {
        kind: 'table',
        title: 'Posts',
        source: { kind: 'markdown', glob: 'content/posts/*.md' },
        columns: ['slug', 'title', 'author', 'draft'],
        display: { draft: { kind: 'boolean' } },
        writable: { columns: ['title', 'author', 'draft'], ops: ['update', 'create', 'remove'] }
      }
    ]
  })
);

const panel = await openPanel(root, DARK);
const { page } = panel;

try {
  await page.waitForTimeout(SETTLE_MS);
  await page.getByText('skip', { exact: true }).click({ timeout: 3000 }).catch(() => undefined);
  await page.locator('[data-testid=data-mode]').click();
  await page.locator('[data-testid=data-view-item]', { hasText: 'Blog posts' }).click();
  await page.locator('[data-testid=cell-editable]').first().waitFor();
  const target = page.locator('[data-testid=cell-editable]', { hasText: 'Launch notes' });
  await target.click();
  const input = page.locator('[data-testid=cell-input]');
  await input.fill('Launch notes, final');
  await page.screenshot({ path: join(SHOTS, '1-inline-edit.png') });

  await input.press('Enter');
  await page.locator('[data-testid=action-dialog]').waitFor();
  assert.match((await page.locator('[data-testid=action-target]').textContent()) ?? '', /update\(\) in content\/posts\/\*\.md/);
  await page.locator('[data-testid=action-enable]').click();
  await page.locator('[data-testid=action-confirm]').waitFor();
  await page.screenshot({ path: join(SHOTS, '2-confirm.png') });

  await page.locator('[data-testid=action-confirm]').click();
  await page.locator('[data-testid=action-note]').waitFor();
  assert.match((await page.locator('[data-testid=block-table]').textContent()) ?? '', /Launch notes, final/);
  await page.screenshot({ path: join(SHOTS, '3-after-edit.png') });

  const file = readFileSync(join(root, 'content/posts/launch-notes.md'), 'utf8');
  assert.match(file, /title: Launch notes, final/);
  assert.match(file, /seo_keywords:\n  - feega/);
  assert.match(file, /Body that stays exactly as written\./);
} finally {
  await panel.close();
}
process.exit(0);
