import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Depth, treesView } from './trees-view';

describe('treesView', () => {
  it('marks the worktree current when the editor is in a subdirectory', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-trees-')));
    mkdirSync(join(root, 'src'));
    const listed = `worktree ${root.replace(/\\/g, '/')}\nHEAD abc\nbranch refs/heads/main\n`;
    const view = await treesView({
      git: async (args) => {
        if (args[0] === 'rev-parse') {
          return { code: 0, out: 'src/\n', err: '' };
        }
        if (args[0] === 'worktree') {
          return { code: 0, out: listed, err: '' };
        }
        return { code: 0, out: '', err: '' };
      },
      prs: null,
      here: join(root, 'src'),
      chats: () => [],
      runs: () => [],
      depth: Depth.Worktrees
    });

    expect(view.trees.map((tree) => tree.current)).toEqual([true]);
  });
});
