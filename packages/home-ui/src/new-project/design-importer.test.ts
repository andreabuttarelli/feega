import { describe, expect, it } from 'vitest';
import { Kind } from '../../../live-edit/src/import-kinds';
import { designImporter } from './design-importer';
import { ImportFailure, ImportProblem, Source } from './model';

const TOKENS = [{ name: 'color/primary', kind: Kind.Color, value: '#004dff' }];

describe('reading a design file', () => {
  it('makes a look from the tokens the reader returns', async () => {
    const importer = designImporter(async () => ({ kind: 'read', tokens: TOKENS }));
    const imported = await importer.read(Source.Figma, 'https://www.figma.com/design/a/B', 'figma design');

    expect(imported.look.palette.accent).toBe('#004dff');
    expect(imported.fileName).toBe('https://www.figma.com/design/a/B');
  });

  it('hands the link to the reader untouched', async () => {
    const seen: string[] = [];
    const importer = designImporter(async (link) => (seen.push(link), { kind: 'read', tokens: TOKENS }));
    await importer.read(Source.Figma, 'https://www.figma.com/design/a/B', '');

    expect(seen).toEqual(['https://www.figma.com/design/a/B']);
  });

  it('fails with the reason when the reader has a problem', async () => {
    const importer = designImporter(async () => ({ kind: 'problem', problem: ImportProblem.NotConnected }));

    await expect(importer.read(Source.Figma, 'x', '')).rejects.toEqual(new ImportFailure(ImportProblem.NotConnected));
  });

  it('does not pretend to read Penpot', async () => {
    const importer = designImporter(async () => ({ kind: 'read', tokens: TOKENS }));

    await expect(importer.read(Source.Penpot, 'x', '')).rejects.toEqual(new ImportFailure(ImportProblem.Unsupported));
  });
});
