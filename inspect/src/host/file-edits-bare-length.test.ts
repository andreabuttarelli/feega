import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { Scope } from '@feega/live-edit/scoped-rule';
import { fileEdits } from './file-edits';

const PAGE = '<style>\n  h1 {\n    margin: 0;\n  }\n</style>\n\n<h1>Hi</h1>\n';

describe('a length written without a unit', () => {
  it('is refused and nothing is written', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-bare-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { svelte: '^5.0.0' } }));
    writeFileSync(join(root, 'src/Page.svelte'), PAGE);

    const out = await fileEdits(root).edit({ at: 'src/Page.svelte:7:1', prop: LiveProp.FontSize, value: '33', css: { 'font-size': '33' }, scope: Scope.Element });

    expect(out.ok).toBe(false);
    expect(!out.ok && out.reason).toContain('font-size needs a unit');
    expect(readFileSync(join(root, 'src/Page.svelte'), 'utf8')).toBe(PAGE);
  });
});
