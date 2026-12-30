import { describe, expect, it } from 'vitest';
import { stylePatch } from './class-patch';
import { LiveProp } from './live-fields';
import { scopedRule } from './scoped-rule';

async function filled(file: string, open: string) {
  const out = await stylePatch(async () => `${open}\n`, { file, line: 1, col: 1 }, { prop: LiveProp.Fill, value: 'red-500' });
  return out.files[0]?.after.trimEnd();
}

describe('literal class attributes', () => {
  it('rewrites a single-quoted class instead of adding a second one', async () => {
    expect(await filled('a.svelte', "<div class='p-2'>x</div>")).toBe('<div class="p-2 bg-red-500">x</div>');
  });

  it('rewrites the class attribute, not class= inside another attribute', async () => {
    expect(await filled('a.svelte', '<div title=\' class="btn"\' class="real">x</div>')).toBe('<div title=\' class="btn"\' class="real bg-red-500">x</div>');
  });

  it('rewrites a class written with spaces around the equals sign', async () => {
    expect(await filled('a.svelte', '<div class = "p-2">x</div>')).toBe('<div class="p-2 bg-red-500">x</div>');
  });
});

describe('scoped class rules', () => {
  it('reads a single-quoted class as a literal', async () => {
    const out = await scopedRule(async () => "<div class='lead'>x</div>\n", { file: 'a.svelte', line: 1, col: 1 }, { color: 'red' });

    expect(out.ok).toBe(true);
  });
});
