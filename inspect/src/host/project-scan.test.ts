import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanProject } from './project-scan';

function projectOf(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'scan-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }

  return root;
}

describe('scanning a project, with or without the native addon', () => {
  it('keeps gitignored files and walks in name order, so the cap picks the same ones', async () => {
    const root = projectOf({ '.gitignore': 'gen/', '.git/config': '', 'src/z.css': '', 'gen/theme.css': '', 'b.css': '', 'a/deep/c.css': '' });
    const found = async (max: number) => (await scanProject(root, max)).sheets.map((path) => relative(root, path));

    expect(await found(Infinity)).toEqual(['a/deep/c.css', 'b.css', 'gen/theme.css', 'src/z.css']);
    expect(await found(2)).toEqual(['a/deep/c.css', 'b.css']);
  });
});
