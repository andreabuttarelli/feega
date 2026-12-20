import { describe, expect, it } from 'vitest';
import { literalText } from './literal-text';

const FILE = 'src/Works.svelte';
const page = (body: string, script = '') => `<script>\n  import { lower } from './lower';\n${script}</script>\n\n  <p>${body}</p>\n`;

const lineOf = (source: string) => source.split('\n').findIndex((line) => line.includes('<p>')) + 1;

const written = async (source: string, value: string, was?: string, files: Record<string, string> = {}) => {
  const all: Record<string, string> = { [FILE]: source, ...files };
  const out = await literalText(async (path) => all[path] ?? null, { file: FILE, line: lineOf(source), col: 3 }, value, was);

  return out.ok ? out.changes.map((change) => change.after) : out;
};

describe('text through a wrapper function', () => {
  it('writes into the literal inside lower() and keeps the call', async () => {
    const source = page(`{lower('Works with')}`);

    expect(await written(source, 'runs with')).toEqual([source.replace('Works with', 'runs with')]);
  });

  it('writes into the constant lower() reads', async () => {
    const source = page('{lower(LABEL)}', `  const LABEL = 'Works with';\n`);

    expect(await written(source, 'runs with')).toEqual([source.replace('Works with', 'runs with')]);
  });

  it('writes into the member of an object lower() reads', async () => {
    const source = page('{lower(COPY.label)}', `  const COPY = { label: 'Works with' };\n`);

    expect(await written(source, 'runs with')).toEqual([source.replace('Works with', 'runs with')]);
  });

  it('keeps the casing of the untouched words when upper() shows them in capitals', async () => {
    const source = page(`{upper('Works with Feega')}`);

    expect(await written(source, 'WORKS WITH FEEGA NOW', 'WORKS WITH FEEGA')).toEqual([source.replace('Works with Feega', 'Works with Feega NOW')]);
  });

  it('writes the typed text when the wrapper is not a known case transform', async () => {
    const source = page(`{polish('Works with')}`);

    expect(await written(source, 'Runs with')).toEqual([source.replace('Works with', 'Runs with')]);
  });

  it('edits the literal between other text of the same element', async () => {
    const source = page(`Now {lower('Works with')} here`);

    expect(await written(source, 'Now runs with here', 'Now works with here')).toEqual([source.replace('Works with', 'runs with')]);
  });

  it('keeps the source casing of the words the user did not touch under lower()', async () => {
    const source = page(`{lower('Works With Feega')}`);

    expect(await written(source, 'works with feega now', 'works with feega')).toEqual([source.replace('Works With Feega', 'Works With Feega now')]);
  });

  it('refuses a call that takes more than the one literal and names where it is', async () => {
    const source = page(`{lower('Works with', locale)}`);
    const out = await written(source, 'x');

    expect(out).toMatchObject({ ok: false, reason: expect.stringContaining('This text comes from') });
  });

  it('says where a prop wrapped by lower() comes from', async () => {
    const source = page('{lower(subtitle)}', '');
    const out = await written(source, 'x');

    expect(out).toEqual({ ok: false, reason: `This text comes from \`{lower(subtitle)}\`: edit it in ${FILE}:${lineOf(source)}`, at: { file: FILE, line: lineOf(source), col: 6 } });
  });
});
