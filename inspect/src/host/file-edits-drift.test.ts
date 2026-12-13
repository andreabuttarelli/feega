import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { occurrencesAt } from '@feega/live-edit/unlinked-colours';
import { describe, expect, it } from 'vitest';
import { driftExceptions } from './design-config';
import { fileEdits } from './file-edits';
import { ExceptionOp } from './design-config';

const CSS = ':root {\n  --white: #fff;\n}\n';
const HERO = '<p style="color: #ffffff">a</p>\n<p style="color: white">b</p>\n';
const FOOTER = '<p style="color: #ffffff">c</p>\n';
const EXCEPTION = { file: 'src/Hero.svelte', context: '<p style="color: white">b</p>', literal: 'white' };

function app() {
  const root = mkdtempSync(join(tmpdir(), 'drift-edits-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/app.css'), CSS);
  writeFileSync(join(root, 'src/Hero.svelte'), HERO);
  writeFileSync(join(root, 'src/Footer.svelte'), FOOTER);

  return root;
}

const read = (root: string, path: string) => readFileSync(join(root, path), 'utf8');

async function unlinked(edits: ReturnType<typeof fileEdits>) {
  return (await edits.colourDrift([])).styles;
}

describe('drift links in the history of the editor', () => {
  it('lists one linked place as an edit and undoes it', async () => {
    const root = app();
    const edits = fileEdits(root);
    const [first] = occurrencesAt(await unlinked(edits), '--white').slice(0, 1);

    await edits.driftLink([first]);

    expect(edits.history()).toHaveLength(1);
    expect(edits.history()[0]).toMatchObject({ prop: 'style', scope: 'design system' });

    await edits.undo();

    expect(read(root, 'src/Hero.svelte') + read(root, 'src/Footer.svelte')).toBe(HERO + FOOTER);
    expect(edits.history()).toHaveLength(0);
  });

  it('links every place as one change and one undo that reverts every file', async () => {
    const root = app();
    const edits = fileEdits(root);

    await edits.driftLink(occurrencesAt(await unlinked(edits), '--white'));

    expect(read(root, 'src/Hero.svelte')).toContain('var(--white)');
    expect(read(root, 'src/Footer.svelte')).toContain('var(--white)');
    expect(edits.history()).toHaveLength(1);
    expect(edits.history()[0].files.sort()).toEqual(['src/Footer.svelte', 'src/Hero.svelte']);

    await edits.undo();

    expect(read(root, 'src/Hero.svelte')).toBe(HERO);
    expect(read(root, 'src/Footer.svelte')).toBe(FOOTER);
    expect(edits.history()).toHaveLength(0);
  });
});

describe('drift exceptions in the history of the editor', () => {
  it('lists an exception as an edit of the design config', async () => {
    const root = app();
    const edits = fileEdits(root);

    const out = await edits.driftExceptions(ExceptionOp.Add, [EXCEPTION]);

    expect(out.ok).toBe(true);
    expect(await driftExceptions(root)).toEqual([EXCEPTION]);
    expect(edits.history()).toHaveLength(1);
    expect(edits.history()[0]).toMatchObject({ prop: 'exception', scope: 'design system', files: ['.feega/design.json'] });
  });

  it('undoes an exception and redoes it', async () => {
    const root = app();
    const edits = fileEdits(root);
    await edits.driftExceptions(ExceptionOp.Add, [EXCEPTION]);

    await edits.undo();

    expect(await driftExceptions(root)).toEqual([]);

    await edits.redo();

    expect(await driftExceptions(root)).toEqual([EXCEPTION]);
  });

  it('keeps the other keys of the config when it adds one', async () => {
    const root = app();
    mkdirSync(join(root, '.feega'));
    writeFileSync(join(root, '.feega/design.json'), '{"other":1}\n');
    const edits = fileEdits(root);

    await edits.driftExceptions(ExceptionOp.Add, [EXCEPTION]);
    await edits.undo();

    expect(read(root, '.feega/design.json')).toBe('{"other":1}\n');
  });

  it('restores an exception as an edit that can be undone', async () => {
    const root = app();
    const edits = fileEdits(root);
    await edits.driftExceptions(ExceptionOp.Add, [EXCEPTION]);

    await edits.driftExceptions(ExceptionOp.Restore, [EXCEPTION]);

    expect(await driftExceptions(root)).toEqual([]);
    expect(edits.history()).toHaveLength(2);
    expect(edits.history()[0]).toMatchObject({ prop: 'exception', value: 'restore white' });

    await edits.undo();

    expect(await driftExceptions(root)).toEqual([EXCEPTION]);
  });

  it('adds several exceptions as one undo step', async () => {
    const root = app();
    const edits = fileEdits(root);
    const other = { ...EXCEPTION, literal: '#ffffff', context: '<p style="color: #ffffff">a</p>' };

    await edits.driftExceptions(ExceptionOp.Add, [EXCEPTION, other]);

    expect(edits.history()).toHaveLength(1);

    await edits.undo();

    expect(await driftExceptions(root)).toEqual([]);
  });

  it('records nothing when the exception is already there', async () => {
    const edits = fileEdits(app());
    await edits.driftExceptions(ExceptionOp.Add, [EXCEPTION]);

    await edits.driftExceptions(ExceptionOp.Add, [EXCEPTION]);

    expect(edits.history()).toHaveLength(1);
  });
});
