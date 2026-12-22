import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createVariant, writeOverride } from '../../../../packages/source-map/src/variants-store';
import { overviewOf } from './overview';
import { ProposalState, type Proposal } from './proposal';

const HERO = 'src/Hero.css';

async function projectWith(before: string, after: string) {
  const root = mkdtempSync(join(tmpdir(), 'overview-'));
  mkdirSync(dirname(join(root, HERO)), { recursive: true });
  writeFileSync(join(root, HERO), before);
  const made = await createVariant(root, { name: 'v', routes: ['/'] });
  await writeOverride(root, made.id, HERO, after);
  const proposal: Proposal = { id: 'p1', agent: 'Designer', project: 'site', route: '/', line: 'Bolder', variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: '2026-12-22T10:00:00.000Z' };

  return { root, proposal };
}

describe('the shape of a proposal for the deck', () => {
  it('counts the files and the lines added and removed', async () => {
    const { root, proposal } = await projectWith('a\nb\nc\n', 'a\nB\nc\nd\n');

    const { shape } = await overviewOf(root, [proposal], []);

    expect(shape.p1).toEqual({ routes: ['/'], files: 1, added: 2, removed: 1 });
  });

  it('counts every line of a file the proposal creates', async () => {
    const { root, proposal } = await projectWith('', 'x\ny\n');

    const { shape } = await overviewOf(root, [proposal], []);

    expect(shape.p1).toMatchObject({ files: 1, added: 2, removed: 0 });
  });

  it('counts only its own lines once the page has moved on in another place', async () => {
    const { root, proposal } = await projectWith('a\nb\nc\nd\ne\nf\n', 'a\nB\nc\nd\ne\nf\n');
    writeFileSync(join(root, HERO), 'a\nb\nc\nd\ne\nF\n');

    const { shape } = await overviewOf(root, [proposal], []);

    expect(shape.p1).toEqual({ routes: ['/'], files: 1, added: 1, removed: 1 });
  });

  it('says the page changed since when the same lines moved', async () => {
    const { root, proposal } = await projectWith('a\nb\nc\n', 'a\nB\nc\n');
    writeFileSync(join(root, HERO), 'a\nbeta\nc\n');

    const { shape } = await overviewOf(root, [proposal], []);

    expect(shape.p1).toEqual({ routes: ['/'], files: 1, stale: [HERO] });
  });
});
