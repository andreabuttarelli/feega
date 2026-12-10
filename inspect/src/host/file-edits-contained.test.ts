import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { fileEdits } from './file-edits';

const PAGE = '<section class="px-4"><p>hi</p></section>\n';

function project() {
  const base = mkdtempSync(join(tmpdir(), 'edits-contained-'));
  const root = join(base, 'app');
  const outside = join(base, 'outside');
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(outside, 'Page.svelte'), PAGE);
  symlinkSync(outside, join(root, 'src/linked'));

  return { root, outside };
}

describe('edits that leave the project through a symlink', () => {
  it('does not edit a file behind a symlink to another folder', async () => {
    const { root } = project();

    const out = await fileEdits(root).edit({ at: 'src/linked/Page.svelte:1:1', prop: LiveProp.Padding, side: Side.X, value: '24px', rem: 16 });

    expect(out.ok).toBe(false);
  });

  it('does not let an agent write a new file behind the symlink', async () => {
    const { root, outside } = project();

    const out = await fileEdits(root).agentWrite('src/linked/new.txt', 'x', 'Codex');

    expect(out.ok).toBe(false);
    expect(existsSync(join(outside, 'new.txt'))).toBe(false);
  });
});
