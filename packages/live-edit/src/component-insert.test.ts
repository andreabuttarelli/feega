import { describe, expect, it } from 'vitest';
import { AddPlace } from './add-node';
import { componentInsert } from './component-insert';
import type { ReadFile } from './files';

const files = (map: Record<string, string>): ReadFile => async (path) => map[path] ?? null;

const REACT_BUTTON =
  "export type ButtonProps = { variant?: 'primary' | 'secondary'; size?: 'sm' | 'lg'; label?: string; disabled?: boolean };\n\nexport function Button({ variant = \"primary\", size = \"sm\", label = \"Go\", disabled = false, ...rest }: ButtonProps) {\n  return <button {...rest} />;\n}\n";
const SVELTE_BUTTON = '<script lang="ts">\n  let { variant = "primary", label = "Go" }: { variant?: "primary" | "secondary"; label?: string } = $props();\n</script>\n\n<button>{label}</button>\n';
const TSX_PAGE = 'export default function App() {\n  return (\n    <main>\n      <h1>Title</h1>\n    </main>\n  );\n}\n';
const SVELTE_PAGE = '<main>\n  <h1>Title</h1>\n</main>\n';

const react = { 'package.json': JSON.stringify({ dependencies: { react: '1' } }), 'src/App.tsx': TSX_PAGE, 'src/components/figma/Button.tsx': REACT_BUTTON };
const kit = { 'package.json': JSON.stringify({ dependencies: { '@sveltejs/kit': '1', svelte: '5' } }), 'src/routes/+page.svelte': SVELTE_PAGE, 'src/lib/components/figma/Button.svelte': SVELTE_BUTTON };

describe('componentInsert', () => {
  it('drops a React component with its variant props and the import', async () => {
    const out = await componentInsert(files(react), { file: 'src/App.tsx', line: 4, col: 7 }, AddPlace.After, { file: 'src/components/figma/Button.tsx', name: 'Button' });

    expect(out.ok).toBe(true);
    const page = out.ok ? out.changes.find((change) => change.path === 'src/App.tsx')!.after : '';
    expect(page).toContain('<Button variant="primary" size="sm" />');
    expect(page).toContain("import { Button } from './components/figma/Button';");
  });

  it('drops a Svelte component with the $lib import', async () => {
    const out = await componentInsert(files(kit), { file: 'src/routes/+page.svelte', line: 2, col: 3 }, AddPlace.After, { file: 'src/lib/components/figma/Button.svelte', name: 'Button' });

    const page = out.ok ? out.changes[0]!.after : '';
    expect(page).toContain('<Button variant="primary" />');
    expect(page).toContain("import Button from '$lib/components/figma/Button.svelte';");
  });

  it('says so when the component file is gone', async () => {
    const out = await componentInsert(files({ ...react, 'src/components/figma/Button.tsx': undefined as never }), { file: 'src/App.tsx', line: 4, col: 7 }, AddPlace.After, { file: 'src/components/figma/Button.tsx', name: 'Button' });

    expect(out).toMatchObject({ ok: false, reason: 'src/components/figma/Button.tsx could not be read' });
  });
});
