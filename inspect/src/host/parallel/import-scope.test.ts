import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { importsOf, scopeOf } from './import-scope';

const made: string[] = [];

function project(files: Record<string, string>) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'feega-scope-')));
  made.push(dir);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }

  return dir;
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('importsOf', () => {
  it('reads relative imports, side-effect imports, re-exports and requires, never packages', () => {
    const text = `import a from './a';\nimport { b } from "../b";\nimport './c.css';\nexport * from './d';\nconst e = require('./e');\nimport react from 'react';\nimport x from '@scope/pkg';`;

    expect(importsOf(text)).toEqual(['./a', '../b', './c.css', './d', './e']);
  });
});

describe('scopeOf', () => {
  it('is the component file and everything it imports, however deep, once', async () => {
    const dir = project({
      'src/Showcase.tsx': `import { tone } from './tone';\nimport './showcase.css';\nimport { Icon } from './icons';`,
      'src/tone.ts': `import { palette } from '../lib/palette';\nexport const tone = palette;`,
      'src/showcase.css': 'a{}',
      'src/icons/index.tsx': `import { tone } from '../tone';`,
      'lib/palette.ts': 'export const palette = 1;',
      'src/Other.tsx': 'export {}'
    });

    expect(await scopeOf(dir, 'src/Showcase.tsx')).toEqual(['lib/palette.ts', 'src/Showcase.tsx', 'src/icons/index.tsx', 'src/showcase.css', 'src/tone.ts']);
  });

  it('is empty when the component does not exist in this version', async () => {
    expect(await scopeOf(project({ 'src/a.tsx': '' }), 'src/Missing.tsx')).toEqual([]);
  });
});
