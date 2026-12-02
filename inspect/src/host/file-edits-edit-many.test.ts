import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { fileEdits } from './file-edits';

const TAILWIND = JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } });
const LIST = '<ul>\n  <li class="text-sm">a</li>\n  <li class="text-lg">b</li>\n</ul>\n';
const OTHER = '<p class="text-xs">c</p>\n';

function app(): string {
  const root = mkdtempSync(join(tmpdir(), 'edit-many-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), TAILWIND);
  writeFileSync(join(root, 'src/List.svelte'), LIST);
  writeFileSync(join(root, 'src/Other.svelte'), OTHER);
  return root;
}

const file = (root: string, name: string) => readFileSync(join(root, 'src', name), 'utf8');
const colour = (at: string) => ({ at, prop: LiveProp.Color, value: '#ff0000' });

describe('fileEdits.editMany', () => {
  it('writes the colour to every element, in two files, as one undo step', async () => {
    const root = app();
    const edits = fileEdits(root);
    const out = await edits.editMany([colour('src/List.svelte:2:3'), colour('src/List.svelte:3:3'), colour('src/Other.svelte:1:1')], false);

    expect(out.ok).toBe(true);
    expect(file(root, 'List.svelte')).toBe('<ul>\n  <li class="text-sm text-[#ff0000]">a</li>\n  <li class="text-lg text-[#ff0000]">b</li>\n</ul>\n');
    expect(file(root, 'Other.svelte')).toBe('<p class="text-xs text-[#ff0000]">c</p>\n');
    expect(edits.history()).toHaveLength(1);

    await edits.undo();

    expect(file(root, 'List.svelte')).toBe(LIST);
    expect(file(root, 'Other.svelte')).toBe(OTHER);
    expect(edits.canUndo()).toBe(false);
  });

  it('writes nothing when one element cannot be edited', async () => {
    const root = app();
    const edits = fileEdits(root);
    const out = await edits.editMany([colour('src/List.svelte:2:3'), colour('../escape.svelte:1:1')], false);

    expect(out.ok).toBe(false);
    expect(file(root, 'List.svelte')).toBe(LIST);
    expect(edits.canUndo()).toBe(false);
  });
});
