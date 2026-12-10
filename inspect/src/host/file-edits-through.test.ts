import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { fileEdits } from './file-edits';

const PAGE = '<section class="px-4 py-8 text-black"></section>\n';
const AT = 'src/Page.svelte:1:1';
const PADDING = { at: AT, prop: LiveProp.Padding, side: Side.Y, value: '16px', rem: 16 };
const COLOR = { at: AT, prop: LiveProp.Color, value: '#ff0000' };

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'feega-through-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(root, 'src/Page.svelte'), PAGE);
  return { root, read: () => readFileSync(join(root, 'src/Page.svelte'), 'utf8'), edits: fileEdits(root) };
}

describe('reverting through later edits', () => {
  it('later lists the edits after one, newest first', async () => {
    const { edits } = setup();
    await edits.edit(PADDING);
    await edits.edit(COLOR);
    const [color, padding] = edits.history();

    expect(edits.later(padding.id).map((c) => c.id)).toEqual([color.id]);
    expect(edits.later(color.id)).toEqual([]);
  });

  it('undoThrough puts the files back byte for byte', async () => {
    const { edits, read } = setup();
    await edits.edit(PADDING);
    await edits.edit(COLOR);
    const padding = edits.history()[1];

    expect((await edits.undoThrough(padding.id)).ok).toBe(true);
    expect(read()).toBe(PAGE);
    expect(edits.history()).toEqual([]);
  });

  it('one redo brings back everything it reverted', async () => {
    const { edits, read } = setup();
    await edits.edit(PADDING);
    await edits.edit(COLOR);
    const both = read();
    await edits.undoThrough(edits.history()[1].id);
    await edits.redo();

    expect(read()).toBe(both);
    expect(edits.history()).toHaveLength(2);
    expect(edits.canRedo()).toBe(false);
  });

  it('stops and keeps the rest when a later file changed by hand', async () => {
    const { edits, root, read } = setup();
    await edits.edit(PADDING);
    await edits.edit(COLOR);
    writeFileSync(join(root, 'src/Page.svelte'), 'by hand');

    expect((await edits.undoThrough(edits.history()[1].id)).ok).toBe(false);
    expect(read()).toBe('by hand');
    expect(edits.history()).toHaveLength(2);
  });
});
