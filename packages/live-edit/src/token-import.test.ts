import { describe, expect, it } from 'vitest';
import { scanDesign } from './design-system';
import { DiffAction, Kind as ImportKind, diffTokens, planImport, type ImportToken } from './token-import';

const CSS = `@theme {
  --color-primary-500: #3b82f6;
  --color-ink: #111111;
  --radius-md: 8px;
}

.dark {
  --color-ink: #eeeeee;
}
`;

const SHEETS = [{ path: 'src/app.css', text: CSS }];

const token = (over: Partial<ImportToken>): ImportToken => ({ name: '--color-primary-500', kind: ImportKind.Color, value: '#3b82f6', ...over });

const rowOf = (rows: ReturnType<typeof diffTokens>, name: string, mode?: string) => rows.find((r) => r.name === name && r.mode === mode);

describe('diffTokens', () => {
  const items = scanDesign(SHEETS);

  it('skips a token that already holds the value, whatever the colour spelling', () => {
    const rows = diffTokens([token({ value: '#3B82F6' }), token({ name: '--radius-md', kind: ImportKind.Radius, value: '8px' })], items);

    expect(rows.map((r) => r.action)).toEqual([DiffAction.Skip, DiffAction.Skip]);
  });

  it('updates a token whose value differs and shows the code value', () => {
    const rows = diffTokens([token({ value: '#ff0000' })], items);

    expect(rows[0]).toMatchObject({ action: DiffAction.Update, code: '#3b82f6', figma: '#ff0000' });
  });

  it('adds a token the project does not have', () => {
    const rows = diffTokens([token({ name: '--color-accent', value: '#00ff00' })], items);

    expect(rows[0]).toMatchObject({ action: DiffAction.Add, code: null });
  });

  it('compares a mode against the code mode of the same token', () => {
    const rows = diffTokens([token({ name: '--color-ink', value: '#eeeeee', mode: 'Dark' }), token({ name: '--color-ink', value: '#000000', mode: 'Dark' })], items);

    expect(rows.map((r) => r.action)).toEqual([DiffAction.Skip, DiffAction.Update]);
  });
});

describe('planImport', () => {
  it('updates an existing declaration in place', async () => {
    const out = await planImport(SHEETS, [{ name: '--color-primary-500', value: '#ff0000' }]);

    expect(out.changes[0].after).toContain('--color-primary-500: #ff0000;');
    expect(out.changes[0].after).toContain('--color-ink: #111111;');
  });

  it('adds a new declaration at the end of the theme block', async () => {
    const out = await planImport(SHEETS, [{ name: '--color-accent', value: '#00ff00' }]);

    expect(out.changes[0].after).toContain('  --radius-md: 8px;\n  --color-accent: #00ff00;\n}');
  });

  it('adds a mode value to the block of that mode', async () => {
    const out = await planImport(SHEETS, [{ name: '--color-accent', value: '#001100', mode: 'Dark' }]);

    expect(out.changes[0].after).toContain('.dark {\n  --color-ink: #eeeeee;\n  --color-accent: #001100;\n}');
  });

  it('updates the value of a mode in its own block', async () => {
    const out = await planImport(SHEETS, [{ name: '--color-ink', value: '#222222', mode: 'Dark' }]);

    expect(out.changes[0].after).toContain('.dark {\n  --color-ink: #222222;');
    expect(out.changes[0].after).toContain('--color-ink: #111111;');
  });

  it('applies several rows on one file as one change set', async () => {
    const out = await planImport(SHEETS, [
      { name: '--color-primary-500', value: '#ff0000' },
      { name: '--color-accent', value: '#00ff00' },
      { name: '--radius-md', value: '12px' }
    ]);

    expect(out.changes).toHaveLength(1);
    expect(out.changes[0].before).toBe(CSS);
    expect(out.changes[0].after).toContain('--color-primary-500: #ff0000;');
    expect(out.changes[0].after).toContain('--radius-md: 12px;');
    expect(out.changes[0].after).toContain('--color-accent: #00ff00;');
  });

  it('says why a mode without a block cannot be added', async () => {
    const out = await planImport(SHEETS, [{ name: '--color-accent', value: '#001100', mode: 'Night' }]);

    expect(out.changes).toEqual([]);
    expect(out.skipped).toEqual([{ name: '--color-accent', mode: 'Night', reason: 'no Night block in the stylesheets' }]);
  });

  it('says so when the project has no stylesheet with tokens', async () => {
    const out = await planImport([{ path: 'a.css', text: '.a { color: red; }' }], [{ name: '--color-x', value: '#fff' }]);

    expect(out.skipped[0].reason).toBe('no stylesheet with tokens');
  });
});
