import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sourceStamp } from './source-stamp';

describe('sourceStamp', () => {
  it('holds while nothing changed', async () => {
    const root = mkdtempSync(join(tmpdir(), 'stamp-'));
    writeFileSync(join(root, 'a.ts'), 'one');

    expect(await sourceStamp(root)).toBe(await sourceStamp(root));
  });

  it('moves when a source is edited or added', async () => {
    const root = mkdtempSync(join(tmpdir(), 'stamp-'));
    writeFileSync(join(root, 'a.ts'), 'one');
    const first = await sourceStamp(root);

    writeFileSync(join(root, 'a.ts'), 'three');
    const edited = await sourceStamp(root);
    writeFileSync(join(root, 'b.ts'), 'x');

    expect(edited).not.toBe(first);
    expect(await sourceStamp(root)).not.toBe(edited);
  });

  it('moves on a second edit of the same file', async () => {
    const root = mkdtempSync(join(tmpdir(), 'stamp-'));
    writeFileSync(join(root, 'a.ts'), 'one');
    writeFileSync(join(root, 'a.ts'), 'two');
    const first = await sourceStamp(root);

    await new Promise((resolve) => setTimeout(resolve, 20));
    writeFileSync(join(root, 'a.ts'), 'six');

    expect(await sourceStamp(root)).not.toBe(first);
  });
});
