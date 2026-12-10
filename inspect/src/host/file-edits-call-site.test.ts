import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { fileEdits } from './file-edits';

const CARD = `export function CardTitle({ className, ...props }) {
  return <div data-slot="card-title" className={className} {...props} />;
}
`;

const PAGE = `import { CardTitle } from './ui/card';

export function Overview() {
  return <CardTitle>Total Revenue</CardTitle>;
}
`;

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'feega-call-site-'));
  mkdirSync(join(root, 'src/ui'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { vite: '^5.0.0' } }));
  writeFileSync(join(root, 'src/ui/card.tsx'), CARD);
  writeFileSync(join(root, 'src/overview.tsx'), PAGE);
  return root;
}

describe('editing text a component receives as children', () => {
  it('lands in the page that writes the text', async () => {
    const root = project();

    const out = await fileEdits(root).edit({ at: 'src/ui/card.tsx:2:10', prop: LiveProp.Text, value: 'Net Revenue', was: 'Total Revenue' });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'src/overview.tsx'), 'utf8')).toBe(PAGE.replace('Total Revenue', 'Net Revenue'));
    expect(readFileSync(join(root, 'src/ui/card.tsx'), 'utf8')).toBe(CARD);
  });
});
