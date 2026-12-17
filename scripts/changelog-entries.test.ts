import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHANGELOG_DIR, bundleEntries, entryFiles } from './changelog-entries';
import { MAX_ENTRIES } from './changelog-prune.mjs';

const ISO_DATE_LENGTH = 10;

async function evaluated(code: string): Promise<{ date: string }[]> {
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return (await import(/* @vite-ignore */ url)).default;
}

describe('changelog entries bundle', () => {
  it('le entry escono dal file più recente al più vecchio, come i nomi file', async () => {
    const { code } = await bundleEntries(CHANGELOG_DIR);
    const entries = await evaluated(code);

    const fileDates = entryFiles(CHANGELOG_DIR).map((f) => basename(f).slice(0, ISO_DATE_LENGTH));
    expect(entries.map((e) => e.date)).toEqual(fileDates);
  });

  it('un file di test non entra nel bundle', () => {
    expect(entryFiles(CHANGELOG_DIR).filter((f) => f.endsWith('.test.ts'))).toEqual([]);
  });

  it('legge solo le MAX_ENTRIES entry più recenti, anche se i file sono di più', () => {
    const dir = mkdtempSync(join(tmpdir(), 'changelog-'));
    const extra = 3;
    const days = Array.from({ length: MAX_ENTRIES + extra }, (_, i) => `2026-01-01-entry-${String(i).padStart(3, '0')}.ts`);
    for (const name of days) {
      writeFileSync(join(dir, name), 'export default {};');
    }

    const read = entryFiles(dir).map((f) => basename(f));

    expect(read).toEqual([...days].reverse().slice(0, MAX_ENTRIES));
  });
});
