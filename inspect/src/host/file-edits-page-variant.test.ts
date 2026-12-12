import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ClassFamily, LiveProp } from '@feega/live-edit/live-fields';
import { createVariant, overrideOf } from '../../../packages/source-map/src/variants-store';
import { fileEdits } from './file-edits';

const PAGE = '<h1 class="hero">Hi</h1>\n';

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'page-variant-'));
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src/Page.svelte'), PAGE);
  writeFileSync(join(root, 'package.json'), '{}');

  return root;
}

const retext = (value: string) => ({ at: 'src/Page.svelte:1:1', prop: LiveProp.Text, family: ClassFamily.Text, value, was: 'Hi' });

describe('editing while a page variant is active', () => {
  it('writes the edit into the variant and leaves the real file alone', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'bold', routes: ['/'] });
    const edits = fileEdits(root, undefined, undefined, undefined, () => made.id);

    const out = await edits.edit(retext('Hello'));

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'src/Page.svelte'), 'utf8')).toBe(PAGE);
    expect(await overrideOf(root, made.id, 'src/Page.svelte')).toBe('<h1 class="hero">Hello</h1>\n');
  });

  it('builds the second edit on the variant, not on the base', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'bold', routes: ['/'] });
    const edits = fileEdits(root, undefined, undefined, undefined, () => made.id);

    await edits.edit(retext('Hello'));
    await edits.edit({ ...retext('Hello again'), was: 'Hello' });

    expect(await overrideOf(root, made.id, 'src/Page.svelte')).toBe('<h1 class="hero">Hello again</h1>\n');
  });

  it('undoes inside the variant, even after the active variant changed', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'bold', routes: ['/'] });
    let active: string | null = made.id;
    const edits = fileEdits(root, undefined, undefined, undefined, () => active);
    await edits.edit(retext('Hello'));
    active = null;

    await edits.undo();

    expect(readFileSync(join(root, 'src/Page.svelte'), 'utf8')).toBe(PAGE);
    expect(await overrideOf(root, made.id, 'src/Page.svelte')).toBe(PAGE);
  });

  it('edits the real file when no variant is active', async () => {
    const root = project();
    const edits = fileEdits(root, undefined, undefined, undefined, () => null);

    await edits.edit(retext('Hello'));

    expect(readFileSync(join(root, 'src/Page.svelte'), 'utf8')).toBe('<h1 class="hero">Hello</h1>\n');
    expect(existsSync(join(root, '.feega'))).toBe(false);
  });
});
