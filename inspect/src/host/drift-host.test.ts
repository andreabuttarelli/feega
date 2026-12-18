import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../messages';
import { DESIGN_CONFIG } from './design-config';
import { driftHost } from './drift-host';
import type { DesignPass } from './file-edits';

const FILE = 'a.css';
const LITERAL = '#abc';
const CONTEXT = 'color: #abc';

const occurrence = { token: '--c', file: FILE, line: 1, col: 18, text: CONTEXT, literal: LITERAL, context: CONTEXT, replacement: 'var(--c)' };
const pass = { colour: { styles: [{ id: 'c', token: '--c', value: LITERAL, occurrences: [occurrence] }], excepted: 0 }, text: { styles: [], excepted: 0, repeated: [] }, buttons: { detached: [] }, types: [] } as unknown as DesignPass;

function tree(css: string, exceptions: unknown[]) {
  const dir = mkdtempSync(join(tmpdir(), 'feega-drift-'));
  mkdirSync(join(dir, '.feega'));
  writeFileSync(join(dir, DESIGN_CONFIG), JSON.stringify({ driftExceptions: exceptions }));
  writeFileSync(join(dir, FILE), css);

  return dir;
}

describe('the drift view', () => {
  it('reads exceptions from the tree it is now in', async () => {
    const main = tree('.stale { color: #abc; }\n', []);
    const other = tree('.fresh { color: #abc; }\n', [{ file: FILE, context: CONTEXT, literal: LITERAL }]);
    let current = main;
    const posted: ViewMessage[] = [];
    const drift = driftHost({ root: () => current, edits: () => ({}) as never, post: (m) => void posted.push(m), written: async (out) => out, designShown: async () => undefined });

    current = other;
    await drift.show(pass);

    const view = posted.find((m) => m.kind === ToView.Drift) as Extract<ViewMessage, { kind: ToView.Drift }>;
    expect(view.excepted).toBe(1);
    expect(view.styles[0].occurrences).toEqual([]);
  });

  it('reads selectors from the tree it is now in', async () => {
    const main = tree('.stale { color: #abc; }\n', []);
    const other = tree('.fresh { color: #abc; }\n', []);
    let current = main;
    const posted: ViewMessage[] = [];
    const drift = driftHost({ root: () => current, edits: () => ({}) as never, post: (m) => void posted.push(m), written: async (out) => out, designShown: async () => undefined });

    current = other;
    await drift.show(pass);

    const view = posted.find((m) => m.kind === ToView.Drift) as Extract<ViewMessage, { kind: ToView.Drift }>;
    expect(view.styles[0].occurrences[0]).toMatchObject({ selector: '.fresh' });
  });
});
