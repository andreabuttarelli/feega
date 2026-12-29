import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { answer } from '../../../packages/boards/src/files';
import { boardSources } from './board-sources';

describe('a board reading project files', () => {
  const base = mkdtempSync(join(tmpdir(), 'sources-'));
  const root = join(base, 'app');
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(join(root, '.feega/boards'), { recursive: true });
  writeFileSync(join(root, 'src/Card.tsx'), 'card');
  writeFileSync(join(root, '.env'), 'KEY=1');
  writeFileSync(join(root, 'secrets.json'), '{}');
  writeFileSync(join(base, 'outside.ts'), 'outside');
  symlinkSync(join(base, 'outside.ts'), join(root, 'src/link.ts'));
  symlinkSync(join(root, '.env'), join(root, 'src/env.ts'));
  const sources = boardSources({ root: () => root, read: (path) => readFile(join(root, path), 'utf8').catch(() => null), ignored: async (path) => path === 'secrets.json' });
  const source = async (path: string) => (await answer(root, { op: 'source', path }, undefined, sources) as { source: string | null }).source;

  it('reads a project file', async () => {
    expect(await source('src/Card.tsx')).toBe('card');
  });

  it.each(['.env', 'src/env.ts', 'secrets.json', '../outside.ts', 'src/link.ts', '/etc/hosts', 'src/../.env', '.feega/boards/../../secrets.json'])('refuses %s', async (path) => {
    expect(await source(path)).toBeNull();
  });
});
