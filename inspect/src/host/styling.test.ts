import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Styling } from '../messages';
import { stylingOf } from './styling';

const rootWith = (manifest: string) => {
  const root = mkdtempSync(join(tmpdir(), 'feega-styling-'));
  writeFileSync(join(root, 'package.json'), manifest);

  return root;
};

describe('stylingOf', () => {
  it('reads Tailwind from a package.json that starts with a BOM', async () => {
    const root = rootWith('\uFEFF{"devDependencies":{"tailwindcss":"4.0.0"}}\n');

    expect(await stylingOf(root)).toBe(Styling.Tailwind);
  });

  it('falls back to CSS when package.json is not JSON', async () => {
    const root = rootWith('{');

    expect(await stylingOf(root)).toBe(Styling.Css);
  });
});
