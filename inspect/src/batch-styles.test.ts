import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { expect, it } from 'vitest';
import { batchStyles } from '../launcher/batch-styles.mjs';

const LIBRARY = createRequire(import.meta.url).resolve('modern-screenshot').replace(/index\.(cjs|js)$/, 'index.mjs');

const copyOf = (source: string) => /function copyCssStyles\([\s\S]*?\n {2}return style;/.exec(source)![0];

it('a page picture writes all the styles of an element at once, so WebKit does not freeze', async () => {
  const source = await readFile(LIBRARY, 'utf8');

  expect(copyOf(source)).toContain('setProperty');
  expect(copyOf(batchStyles(source))).not.toContain('setProperty');
  expect(copyOf(batchStyles(source))).toContain('cssText');
});

it('stops the build when the library changes the copy', () => {
  expect(() => batchStyles('')).toThrow('batch-styles.mjs');
});
