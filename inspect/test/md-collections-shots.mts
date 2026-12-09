import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const FIXTURE = process.env.FIXTURE ?? 'astro-blog';
const WIDTH = Number(process.env.WIDTH ?? 1440);
const SUFFIX = `${FIXTURE}-${process.env.LIGHT ? 'light' : 'dark'}`;
const SETTLE_MS = 1500;
const SAVE_MS = 1400;
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'md-collections-'));
cpSync(fileURLToPath(new URL(`./fixtures/${FIXTURE}`, import.meta.url)), root, { recursive: true });
if (FIXTURE === 'markdown-posts') {
  symlinkSync(MODULES, join(root, 'node_modules'));
}

const SET = FIXTURE === 'astro-blog' ? 'src/content/blog' : 'posts';
const FIRST = FIXTURE === 'astro-blog' ? 'hello-world' : 'launch-notes';
const FIRST_FILE = join(root, SET, `${FIRST}.md`);
const read = (path: string) => readFileSync(path, 'utf8');

const panel = await openPanel(root, process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;
await page.setViewportSize({ width: WIDTH, height: 900 });
const settle = (ms = SETTLE_MS) => page.waitForTimeout(ms);
const shot = async (name: string) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`) });
};

try {
  await settle(2500);
  await page.locator('[data-mode=cms]').click();
  await page.locator('[data-testid=collection-set]').first().waitFor({ timeout: 60000 });
  assert.equal(await page.locator('[data-testid=collection-set]').count(), 1, 'one collection detected');
  await shot('1-sidebar');

  await page.locator('[data-testid=collection-set]').click();
  await page.locator('[data-testid=collection-view]').waitFor();
  const rows = await page.locator('[data-testid=entry-row]').count();
  assert.equal(rows, 3, 'three entries listed');
  assert.ok((await page.locator('[data-testid=draft-badge]').count()) >= 1, 'a draft is marked');
  await shot('2-entries');

  await page.locator('[data-testid=entry-search]').fill('zzz');
  assert.equal(await page.locator('[data-testid=entry-row]').count(), 0, 'search filters');
  await page.locator('[data-testid=entry-search]').fill('');
  await page.locator('[data-testid=entry-sort]').selectOption('title');

  await page.locator(`[data-testid=entry-row][data-slug=${FIRST}]`).click();
  await page.locator('[data-testid=entry-editor]').waitFor();
  await page.locator('[data-testid=body-editor] .edit').first().waitFor();
  await shot('3-editor');

  const before = read(FIRST_FILE);
  const title = page.locator('[data-testid=entry-fields] [data-key=title] input');
  await title.fill(`${await title.inputValue()}!`);
  await page.waitForTimeout(SAVE_MS);
  const afterTitle = read(FIRST_FILE);
  assert.notEqual(afterTitle, before, 'title edit reached the file');
  const changedLines = afterTitle.split('\n').filter((line, at) => line !== before.split('\n')[at]);
  assert.equal(changedLines.length, 1, `only the title line changed, got ${JSON.stringify(changedLines)}`);

  const paragraph = page.locator('[data-testid=body-editor] .edit.p').first();
  await paragraph.click();
  await page.evaluate(() => { const el = document.activeElement as HTMLElement; const range = document.createRange(); range.selectNodeContents(el); range.collapse(false); const sel = getSelection()!; sel.removeAllRanges(); sel.addRange(range); });
  await page.keyboard.type(' Typed in the editor.');
  await page.waitForTimeout(SAVE_MS);
  assert.match(read(FIRST_FILE), /Typed in the editor\./, 'body edit reached the file');
  assert.match(read(FIRST_FILE), /```ts\nconst greeting = 'hello';\n```|1\. Write the posts\n2\. Publish them/, 'rest of the body kept');

  await page.keyboard.press('Meta+a');
  await page.locator('[data-testid=fmt-bold]').dispatchEvent('mousedown');
  await page.waitForTimeout(SAVE_MS);
  assert.match(read(FIRST_FILE), /\*\*/, 'bold wrote markdown');
  await shot('4-edited');

  const draft = page.locator('[data-testid=draft-toggle] input');
  const was = await draft.isChecked();
  await draft.click();
  await page.waitForTimeout(SAVE_MS);
  assert.match(read(FIRST_FILE), new RegExp(`draft: ${!was}`), 'draft toggle wrote the flag');

  if (FIXTURE === 'astro-blog') {
    await page.locator('[data-testid=entry-preview-toggle]').click();
    await page.locator('[data-testid=entry-preview]').waitFor();
    await settle(4000);
    await shot('5-preview');
    await page.locator('[data-testid=entry-preview-toggle]').click();

    await page.locator('[data-testid=entry-back]').click();
    await page.locator('[data-testid=entry-row][data-slug=with-components]').click();
    await page.locator('[data-testid=locked-block]').first().waitFor();
    const mdxFile = join(root, SET, 'with-components.mdx');
    const mdxBefore = read(mdxFile);
    const intro = page.locator('[data-testid=body-editor] .edit.p').first();
    await intro.click();
    await page.evaluate(() => { const el = document.activeElement as HTMLElement; const range = document.createRange(); range.selectNodeContents(el); range.collapse(false); const sel = getSelection()!; sel.removeAllRanges(); sel.addRange(range); });
    await page.keyboard.type(' More.');
    await page.waitForTimeout(SAVE_MS);
    const mdxAfter = read(mdxFile);
    assert.equal(mdxAfter, mdxBefore.replace('component. ', 'component. ').replace('Intro paragraph before the component.', 'Intro paragraph before the component. More.'), 'only the typed paragraph changed, MDX untouched');
    assert.ok(mdxAfter.includes('<Note tone="warn">\n\nThis block is MDX and stays untouched.\n\n</Note>'), 'component preserved byte for byte');
    await shot('6-mdx-locked');
  }

  await page.locator('[data-testid=entry-back]').click();
  await page.locator('[data-testid=new-entry]').click();
  await page.locator('[data-testid=new-entry-title]').fill('My new post');
  await page.locator('[data-testid=new-entry-create]').click();
  await page.locator('[data-testid=entry-editor]').waitFor();
  await settle();
  const created = join(root, SET, 'my-new-post.md');
  assert.ok(existsSync(created) || existsSync(join(root, SET, 'my-new-post.mdx')), 'new post file exists in the collection folder');
  console.log('new file:\n' + read(created));
  await shot('7-new-post');

  await page.locator('[data-testid=entry-delete]').click();
  await shot('8-delete-confirm');
  await page.locator('[data-testid=delete-yes]').click();
  await page.locator('[data-testid=collection-view]').waitFor();
  await settle();
  assert.ok(!existsSync(created), 'delete removed the file');
  assert.equal(await page.locator('[data-testid=entry-row]').count(), 3, 'back to three entries');
  await shot('9-after-delete');
  console.log('OK', FIXTURE);
} finally {
  await panel.close();
  rmSync(root, { recursive: true, force: true });
}
