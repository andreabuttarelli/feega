import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createVariant, listVariants, overrideOf, writeOverride } from '../../../../packages/source-map/src/variants-store';
import { pageVariants } from '../page-variants';
import { proposalInbox } from './inbox';
import { ProposalState } from './proposal';
import { saveProposal } from './proposal-store';

const HERO = 'src/Hero.svelte';
const BEFORE = '<h1>Hi</h1>\n<p>one</p>\n<p>two</p>\n<p>Bye</p>\n';
const AFTER = BEFORE.replace('Hi', 'Hello').replace('Bye', 'See you');

async function project() {
  const root = mkdtempSync(join(tmpdir(), 'parts-'));
  mkdirSync(dirname(join(root, HERO)), { recursive: true });
  writeFileSync(join(root, HERO), BEFORE);
  const variants = pageVariants({
    root: () => root,
    upstream: () => null,
    supported: () => true,
    proxy: async () => ({ url: 'http://x', close: () => undefined }),
    write: async (_, changes) => {
      changes.forEach((c) => writeFileSync(join(root, c.path), c.after));

      return { ok: true } as never;
    }
  });
  const inbox = proposalInbox(() => root, { has: async (id) => (await listVariants(root)).some((m) => m.id === id), apply: variants.apply, discard: variants.discard });
  const made = await createVariant(root, { name: 'Words', routes: ['/'] });
  await writeOverride(root, made.id, HERO, AFTER);
  await saveProposal(root, { id: 'p1', agent: 'Designer', project: 'site', route: '/', line: 'Warmer words', variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: '2026-12-28T10:00:00.000Z', parts: [{ file: HERO, line: 1, title: 'Greet' }] });

  return { root, inbox, variant: made.id, page: () => readFileSync(join(root, HERO), 'utf8') };
}

describe('accepting a proposal piece by piece', () => {
  it('lists its changes', async () => {
    const { inbox } = await project();

    const parts = await inbox.parts('p1');

    expect(parts.ok && parts.parts.changes.map((c) => c.title)).toEqual(['Greet', 'Hero.svelte, line 4']);
  });

  it('writes only the kept one, and undo brings back the whole proposal', async () => {
    const { root, inbox, variant, page } = await project();
    const listed = await inbox.parts('p1');
    const version = listed.ok ? listed.parts.version : '';

    expect(await inbox.accept('p1', { version, keep: ['c1'] })).toMatchObject({ ok: true });
    expect(page()).toBe(BEFORE.replace('Hi', 'Hello'));

    expect(await inbox.undo('p1')).toEqual({ ok: true });
    expect(page()).toBe(BEFORE);
    expect(await overrideOf(root, variant, HERO)).toBe(AFTER);
  });

  it('refuses a stale choice and leaves everything as it was', async () => {
    const { root, inbox, variant, page } = await project();

    const out = await inbox.accept('p1', { version: 'old', keep: ['c1'] });

    expect(out.ok).toBe(false);
    expect(page()).toBe(BEFORE);
    expect(await overrideOf(root, variant, HERO)).toBe(AFTER);
  });
});
