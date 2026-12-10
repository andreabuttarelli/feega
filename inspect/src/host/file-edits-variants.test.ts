import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ApplyAsk } from '../messages';
import { fileEdits } from './file-edits';

const PAGE = `import { Button } from '@/components/ui/button';

export default function Page() {
  return (
    <main>
      <Button variant="outline" size="sm">Save</Button>
    </main>
  );
}
`;

function app(): string {
  const root = mkdtempSync(join(tmpdir(), 'variants-'));
  mkdirSync(join(root, 'src/components/ui'), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{}');
  writeFileSync(join(root, 'src/page.tsx'), PAGE);
  writeFileSync(join(root, 'src/components/ui/button.tsx'), 'export function Button() { return <button />; }\n');
  return root;
}

const ask = (set: ApplyAsk['set'], remove: string[]): ApplyAsk => ({ component: 'src/components/ui/button.tsx', usage: 'src/page.tsx:5:5', set, remove });

describe('writing a variant on a shadcn instance', () => {
  it('changes the prop in the page', async () => {
    const root = app();

    const out = await fileEdits(root).applyProps(ask({ variant: 'ghost' }, []));

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'src/page.tsx'), 'utf8')).toBe(PAGE.replace('"outline"', '"ghost"'));
  });

  it('drops the prop when it goes back to the default, and undo restores it', async () => {
    const root = app();
    const edits = fileEdits(root);

    await edits.applyProps(ask({}, ['variant']));

    expect(readFileSync(join(root, 'src/page.tsx'), 'utf8')).toBe(PAGE.replace(' variant="outline"', ''));
    await edits.undo();
    expect(readFileSync(join(root, 'src/page.tsx'), 'utf8')).toBe(PAGE);
  });
});
