import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KEEP_PREVIEWS, PreviewKind, previewName } from '../agents/preview';
import { previewDirOf, savePreview } from './preview-store';

describe('savePreview', () => {
  it('keeps pictures in the state folder, not the project, and prunes the oldest', async () => {
    const home = mkdtempSync(join(tmpdir(), 'feega-'));
    const dir = previewDirOf(home, '/some/project');
    for (let stamp = 1; stamp <= KEEP_PREVIEWS + 3; stamp++) {
      await savePreview(dir, previewName({ kind: PreviewKind.Board, target: 'b' }, stamp), 'AAAA');
    }

    expect(dir.startsWith(home)).toBe(true);
    expect(readdirSync(dir)).toHaveLength(KEEP_PREVIEWS);
    expect(readdirSync(dir)).not.toContain(previewName({ kind: PreviewKind.Board, target: 'b' }, 1));
  });
});
