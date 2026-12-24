import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { StylingChoice } from '../settings';
import { fileEdits } from './file-edits';

const SECTION = '<section class="px-4 py-8"></section>\n';
const padding = (file: string, value: string) => ({ at: `src/${file}.svelte:1:1`, prop: LiveProp.Padding, side: Side.X, value, rem: 16 });

function app() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-undo-only-')));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(root, 'src/A.svelte'), SECTION);
  writeFileSync(join(root, 'src/B.svelte'), SECTION);
  const edits = fileEdits(root, () => StylingChoice.Auto);
  const read = (file: string) => readFileSync(join(root, `src/${file}.svelte`), 'utf8');
  const touch = (file: string, text: string) => writeFileSync(join(root, `src/${file}.svelte`), text);

  return { edits, read, touch };
}

describe('undoing one change alone', () => {
  it('restores that file, drops it from history, and cmd Z goes on to the previous change', async () => {
    const { edits, read } = app();
    await edits.edit(padding('A', '24px'));
    await edits.edit(padding('B', '32px'));
    const [second, first] = edits.history();
    const changedA = read('A');
    const changedB = read('B');

    const out = await edits.undoOnly(first.id);

    expect(out.ok).toBe(true);
    expect(read('A')).toBe(SECTION);
    expect(read('B')).toBe(changedB);
    expect(edits.history().map((change) => change.id)).toEqual([second.id]);

    await edits.undo();
    expect(read('B')).toBe(SECTION);
    expect(read('A')).toBe(SECTION);
    expect(changedA).not.toBe(SECTION);
    expect((await edits.undo()).ok).toBe(false);
  });

  it('refuses when a later change touched the same file, and writes nothing', async () => {
    const { edits, read } = app();
    await edits.edit(padding('A', '24px'));
    await edits.edit(padding('A', '40px'));
    const [, first] = edits.history();
    const before = read('A');

    const out = await edits.undoOnly(first.id);

    expect(out.ok).toBe(false);
    expect(read('A')).toBe(before);
    expect(edits.history()).toHaveLength(2);
  });

  it('does not bring the change back on redo', async () => {
    const { edits, read } = app();
    await edits.edit(padding('A', '24px'));
    await edits.edit(padding('B', '32px'));
    const [, first] = edits.history();
    await edits.undoOnly(first.id);
    await edits.redo();

    expect(read('A')).toBe(SECTION);
  });

  it('undoes a joined group all or not at all', async () => {
    const { edits, read } = app();
    await edits.edit(padding('A', '24px'));
    await edits.edit(padding('B', '32px'));
    const [second, first] = edits.history();

    expect((await edits.undoOnly([first.id, second.id])).ok).toBe(true);
    expect(read('A')).toBe(SECTION);
    expect(read('B')).toBe(SECTION);
    expect(edits.history()).toHaveLength(0);
  });

  it('writes nothing when any step of the group clashes with a later change', async () => {
    const { edits, read, touch } = app();
    await edits.edit(padding('A', '24px'));
    await edits.edit(padding('B', '32px'));
    const [second, first] = edits.history();
    touch('A', '<section class="px-9"></section>\n');
    const changedB = read('B');

    const out = await edits.undoOnly([first.id, second.id]);

    expect(out.ok).toBe(false);
    expect(read('B')).toBe(changedB);
    expect(edits.history()).toHaveLength(2);
  });
});
