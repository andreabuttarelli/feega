import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { StructureOp } from '@feega/live-edit/structure';
import { fileEdits } from './file-edits';

const LIST = '<ul>\n  <li>a</li>\n  <li>b</li>\n  <li>c</li>\n</ul>\n';
const TSX = 'export default function Page() {\n  return (\n    <main>\n      <h1>Title</h1>\n      <p>Lead</p>\n    </main>\n  );\n}\n';
const VUE = '<template>\n  <main>\n    <h1>Title</h1>\n    <p>Lead</p>\n  </main>\n</template>\n';
const made: string[] = [];

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'inspect-atomic-'));
  made.push(root);
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(root, 'src/List.svelte'), LIST);
  writeFileSync(join(root, 'src/Page.tsx'), TSX);
  writeFileSync(join(root, 'src/App.vue'), VUE);

  return root;
}

const file = (root: string, name: string) => readFileSync(join(root, 'src', name), 'utf8');
const at = (path: string, line: number, col: number) => ({ at: `${path}:${line}:${col}` });

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('a write that fails halfway', () => {
  it('changes no file, records no step and names the file that refused', async () => {
    const root = project();
    chmodSync(join(root, 'src/Page.tsx'), 0o444);
    const edits = fileEdits(root);

    const out = await edits.structureMany({ op: StructureOp.Delete, targets: [at('src/List.svelte', 2, 3), at('src/Page.tsx', 4, 7), at('src/App.vue', 3, 5)] }).catch((error: Error) => ({ ok: false as const, reason: `threw ${error.message}` }));

    expect(out.ok).toBe(false);
    expect(out.ok === false && out.reason).toContain('Page.tsx');
    expect(file(root, 'List.svelte')).toBe(LIST);
    expect(file(root, 'Page.tsx')).toBe(TSX);
    expect(file(root, 'App.vue')).toBe(VUE);
    expect(edits.history()).toHaveLength(0);
    expect(readdirSync(join(root, 'src')).filter((name) => name.endsWith('.feega-tmp'))).toEqual([]);
  });

  it('still writes the same bytes when nothing fails', async () => {
    const root = project();
    const edits = fileEdits(root);

    const out = await edits.structureMany({ op: StructureOp.Delete, targets: [at('src/List.svelte', 2, 3), at('src/Page.tsx', 4, 7)] });

    expect(out.ok).toBe(true);
    expect(file(root, 'List.svelte')).toBe('<ul>\n  <li>b</li>\n  <li>c</li>\n</ul>\n');
    expect(edits.history()).toHaveLength(1);
  });
});
