import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileEdits } from './file-edits';

const CSS = '@theme {\n  --color-brand: #1d3557;\n}\n';
const CARD = '<div class="bg-[#ff0000] text-brand">a</div>\n';
const PAGE = '<p class="text-[#ff0000]">b</p>\n';

function app(): string {
  const root = mkdtempSync(join(tmpdir(), 'design-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(root, 'src/app.css'), CSS);
  writeFileSync(join(root, 'src/Card.svelte'), CARD);
  writeFileSync(join(root, 'src/Page.svelte'), PAGE);
  return root;
}

const file = (root: string, name: string) => readFileSync(join(root, 'src', name), 'utf8');

describe('fileEdits design system', () => {
  it('scans the project into items with where they are used', async () => {
    const items = await fileEdits(app()).designScan();

    expect(items.find((i) => i.id === 'colour:#ff0000')?.uses.map((u) => u.file).sort()).toEqual(['src/Card.svelte', 'src/Page.svelte']);
    expect(items.find((i) => i.id === 'colour:--color-brand')?.uses).toHaveLength(1);
  });

  it('replaces a raw value in every file as one undo step', async () => {
    const root = app();
    const edits = fileEdits(root);
    const out = await edits.designApply({ id: 'colour:#ff0000', value: '#00ff00' });

    expect(out.ok).toBe(true);
    expect(file(root, 'Card.svelte')).toBe('<div class="bg-[#00ff00] text-brand">a</div>\n');
    expect(file(root, 'Page.svelte')).toBe('<p class="text-[#00ff00]">b</p>\n');
    expect(edits.history()).toHaveLength(1);
    expect(edits.history()[0]).toMatchObject({ prop: 'colour', scope: 'design system' });

    await edits.undo();

    expect(file(root, 'Card.svelte')).toBe(CARD);
    expect(file(root, 'Page.svelte')).toBe(PAGE);
  });

  it('edits a token once and leaves its users alone', async () => {
    const root = app();
    await fileEdits(root).designApply({ id: 'colour:--color-brand', value: '#000000' });

    expect(file(root, 'app.css')).toBe('@theme {\n  --color-brand: #000000;\n}\n');
    expect(file(root, 'Card.svelte')).toBe(CARD);
  });

  it('writes nothing when the style is gone', async () => {
    const root = app();
    const edits = fileEdits(root);
    const out = await edits.designApply({ id: 'colour:#123456', value: '#000000' });

    expect(out.ok).toBe(false);
    expect(edits.canUndo()).toBe(false);
  });

  it('edits the value of the theme shown and undoes it in one step', async () => {
    const root = app();
    const themed = '@theme {\n  --color-brand: #1d3557;\n}\n\n.dark {\n  --color-brand: #a8dadc;\n}\n';
    writeFileSync(join(root, 'src/app.css'), themed);
    const edits = fileEdits(root);
    await edits.designApply({ id: 'colour:--color-brand', value: '#111111', mode: 'Dark' });

    expect(file(root, 'app.css')).toBe(themed.replace('#a8dadc', '#111111'));
    expect(edits.history()).toHaveLength(1);

    await edits.undo();

    expect(file(root, 'app.css')).toBe(themed);
  });

  it('loads a Google font and sets the token in the same undo step', async () => {
    const root = app();
    const stacked = '@theme {\n  --font-display: "Inter", sans-serif;\n}\n';
    writeFileSync(join(root, 'src/app.css'), stacked);
    const edits = fileEdits(root);
    await edits.designApply({ id: 'font:--font-display', value: "'Playfair Display', sans-serif", loads: 'Playfair Display' });

    expect(file(root, 'app.css')).toContain("--font-display: 'Playfair Display', sans-serif;");
    expect(file(root, 'app.css')).toContain('family=Playfair+Display');
    expect(edits.history()).toHaveLength(1);

    await edits.undo();

    expect(file(root, 'app.css')).toBe(stacked);
  });
});
