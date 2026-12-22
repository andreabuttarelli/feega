import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { editJournal } from './edit-journal';

it('never grows without end when hosts keep dying during edits', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'feega-journal-')), 'edits.json');
  const died = new Promise<never>(() => undefined);

  for (let i = 0; i < 60; i++) {
    const journal = editJournal(file);
    await new Promise<void>((begun) => {
      void journal.once(`edit-${i}`, {
        write: async () => (await journal.begin({ step: [{ full: '/a', before: 'a', after: 'b' }], what: { at: '', prop: '', value: '', scope: '' } }), begun(), died),
        resume: async () => null,
        resumed: async () => undefined
      });
    });
  }

  const begun = Object.keys(JSON.parse(readFileSync(file, 'utf8')).begun);
  expect(begun).toHaveLength(20);
  expect(begun.at(-1)).toBe('edit-59');
});
