import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileEdits } from './file-edits';

const SHEET = '@theme {\n  --color-primary-500: #3b82f6;\n}\n';
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

function app() {
  const root = mkdtempSync(join(tmpdir(), 'figma-import-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/app.css'), SHEET);
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { tailwindcss: '^4.0.0' } }));

  return { root, read: (path: string) => readFileSync(join(root, path), 'utf8') };
}

const drafts = [
  { path: 'src/components/figma/Button.tsx', content: 'export function Button() {\n  return <button />;\n}\n' },
  { path: 'public/figma/a1b2.png', content: PNG.toString('base64'), encoding: 'base64' as const }
];

describe('importing tokens and components from Figma', () => {
  it('writes the tokens, the component files and the image as one change', async () => {
    const { root, read } = app();
    const edits = fileEdits(root);

    const { written } = await edits.tokensImport([{ name: '--color-accent', value: '#ff5100' }], drafts);

    expect(written.ok).toBe(true);
    expect(read('src/app.css')).toContain('--color-accent: #ff5100;');
    expect(read('src/components/figma/Button.tsx')).toContain('export function Button');
    expect(readFileSync(join(root, 'public/figma/a1b2.png'))).toEqual(PNG);
    expect(edits.history()).toHaveLength(1);
    expect(edits.history()[0]).toMatchObject({ value: '1 tokens and 2 files from Figma', files: expect.arrayContaining(['src/app.css', 'src/components/figma/Button.tsx', 'public/figma/a1b2.png']) });
  });

  it('makes a stylesheet and wires it when the project has none', async () => {
    const root = mkdtempSync(join(tmpdir(), 'figma-import-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/main.tsx'), "import App from './App';\n");
    writeFileSync(join(root, 'package.json'), '{}');
    const edits = fileEdits(root);

    const { written, created } = await edits.tokensImport([{ name: '--brand', value: '#ff5100' }]);

    expect(written.ok).toBe(true);
    expect(created).toBe('src/index.css');
    expect(readFileSync(join(root, 'src/index.css'), 'utf8')).toContain('--brand: #ff5100;');
    expect(readFileSync(join(root, 'src/main.tsx'), 'utf8').startsWith("import './index.css';")).toBe(true);
    expect((await edits.undo()).ok).toBe(true);
    expect(existsSync(join(root, 'src/index.css'))).toBe(false);
  });

  it('one undo takes all of it back', async () => {
    const { root, read } = app();
    const edits = fileEdits(root);
    await edits.tokensImport([{ name: '--color-accent', value: '#ff5100' }], drafts);

    const undone = await edits.undo();

    expect(undone.ok).toBe(true);
    expect(read('src/app.css')).toBe(SHEET);
    expect(existsSync(join(root, 'src/components/figma/Button.tsx'))).toBe(false);
    expect(existsSync(join(root, 'public/figma/a1b2.png'))).toBe(false);
    expect((await edits.undo()).ok).toBe(false);
  });

  it('one undo works after the board was opened and fitted its items', async () => {
    const { root } = app();
    const edits = fileEdits(root);
    const layout = '.feega/boards/sign-in/board.json';
    await edits.tokensImport([], [...drafts, { path: layout, content: '{"title":"Sign in","items":[{"id":"frame","h":10}]}' }]);
    writeFileSync(join(root, layout), '{"title":"Sign in","items":[{"id":"frame","h":900}]}');

    const undone = await edits.undo();

    expect(undone.ok).toBe(true);
    expect(existsSync(join(root, layout))).toBe(false);
    expect(existsSync(join(root, 'src/components/figma/Button.tsx'))).toBe(false);
  });

  it('loads a Google font the file uses, and leaves a system one alone', async () => {
    const { root, read } = app();
    const edits = fileEdits(root);

    await edits.tokensImport([{ name: '--font-body', value: 'Inter' }], [], ['Inter', 'Helvetica Neue']);

    expect(read('src/app.css')).toContain('fonts.googleapis.com/css2?family=Inter');
    expect(read('src/app.css')).not.toContain('Helvetica');
    await edits.undo();
    expect(read('src/app.css')).toBe(SHEET);
  });

  it('never takes back a board that holds something added after the import', async () => {
    const { root } = app();
    const edits = fileEdits(root);
    const layout = '.feega/boards/sign-in/board.json';
    await edits.tokensImport([], [...drafts, { path: layout, content: '{"title":"Sign in","items":[{"id":"frame"}]}' }]);
    writeFileSync(join(root, layout), '{"title":"Sign in","items":[{"id":"frame"},{"id":"my-note"}]}');

    const undone = await edits.undo();

    expect(undone.ok).toBe(false);
    expect(existsSync(join(root, layout))).toBe(true);
  });

  it('components alone write without any token', async () => {
    const { root, read } = app();

    const { written } = await fileEdits(root).tokensImport([], drafts);

    expect(written.ok).toBe(true);
    expect(read('src/app.css')).toBe(SHEET);
  });

  it('with nothing to write, says so', async () => {
    const { root } = app();

    const { written } = await fileEdits(root).tokensImport([{ name: '--color-primary-500', value: '#3b82f6' }], []);

    expect(written).toMatchObject({ ok: false, reason: 'Nothing to import: every selected token already matches.' });
  });
});
