import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Place } from '@feega/plugin-api/protocol';
import { NodeKind, type DesignNode } from './design-paste/design-node';
import { fileEdits } from './file-edits';

const PAGE = '<section class="hero">\n  <h1>Hi</h1>\n</section>\n';
const HEADING_AT = 'src/Page.svelte:2:3';
const CHECKBOX: DesignNode = { kind: NodeKind.Box, name: 'Checkbox', decls: [['display', 'flex'], ['gap', '8px']], children: [{ kind: NodeKind.Text, name: 'Label', decls: [['margin', '0']], text: 'Accetto' }] };
const SCENE = { nodes: [CHECKBOX], leftOut: 0, sheetId: 'board' };

function app(deps: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'penpot-paste-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/Page.svelte'), PAGE);
  writeFileSync(join(root, 'src/app.css'), '');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: deps }));
  return { root, read: (path: string) => readFileSync(join(root, path), 'utf8') };
}

describe('inserting a Penpot board', () => {
  it('writes it after the selected element, with Tailwind classes in a Tailwind project', async () => {
    const { root, read } = app({ tailwindcss: '^4.0.0' });

    const out = await fileEdits(root).penpot(HEADING_AT, SCENE, Place.After);

    expect(out.ok).toBe(true);
    expect(read('src/Page.svelte')).toBe('<section class="hero">\n  <h1>Hi</h1>\n  <div class="flex gap-2">\n    <p class="m-0">Accetto</p>\n  </div>\n</section>\n');
  });

  it('puts plain rules in a style block marked as Penpot', async () => {
    const { root, read } = app();

    await fileEdits(root).penpot(HEADING_AT, SCENE, Place.After);

    expect(read('src/Page.svelte')).toContain('<style>\n/* feega-penpot-board */\n.checkbox {\n  display: flex;\n  gap: 8px;\n}');
  });

  it('refuses an empty board and a place outside the project', async () => {
    const { root } = app();

    expect(await fileEdits(root).penpot(HEADING_AT, { nodes: [], leftOut: 0, sheetId: "board" }, Place.After)).toMatchObject({ ok: false, reason: expect.stringContaining('nothing visible') });
    expect(await fileEdits(root).penpot("nowhere", SCENE, Place.After)).toMatchObject({ ok: false, reason: expect.stringContaining('not a file:line:col') });
  });
});
