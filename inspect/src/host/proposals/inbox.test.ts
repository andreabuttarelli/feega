import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Framework } from '@feega/dev-run/run-plan';
import { createVariant, listVariants, writeOverride } from '../../../../packages/source-map/src/variants-store';
import { pageVariants } from '../page-variants';
import { proposalInbox } from './inbox';
import { ProposalState } from './proposal';
import { listProposals, saveProposal } from './proposal-store';

const HERO = 'src/Hero.svelte';

async function project() {
  const root = mkdtempSync(join(tmpdir(), 'proposals-'));
  mkdirSync(dirname(join(root, HERO)), { recursive: true });
  writeFileSync(join(root, HERO), '<h1>Hi</h1>\n');
  const written: string[] = [];
  const variants = pageVariants({
    root: () => root,
    upstream: () => null,
    supported: () => Framework.SvelteKit !== null,
    proxy: async () => ({ url: 'http://x', close: () => undefined }),
    write: async (_, changes) => {
      changes.forEach((c) => (writeFileSync(join(root, c.path), c.after), written.push(c.path)));

      return { ok: true } as never;
    }
  });
  const inbox = proposalInbox(() => root, { has: async (id) => (await listVariants(root)).some((m) => m.id === id), apply: variants.apply, discard: variants.discard });
  const made = await createVariant(root, { name: 'Bold', routes: ['/'] });
  await writeOverride(root, made.id, HERO, '<h1>Bold</h1>\n');
  await saveProposal(root, { id: 'p1', agent: 'Designer', project: 'site', route: '/', line: 'Bolder hero', variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: '2026-12-17T10:00:00.000Z' });

  return { root, inbox, written, variant: made.id };
}

describe('proposals inbox', () => {
  it('lists a ready proposal', async () => {
    const { inbox } = await project();

    expect((await inbox.ready()).map((p) => p.line)).toEqual(['Bolder hero']);
  });

  it('accept applies the real variant and settles the proposal', async () => {
    const { root, inbox, variant } = await project();

    expect(await inbox.accept('p1')).toEqual({ ok: true });

    expect(readFileSync(join(root, HERO), 'utf8')).toBe('<h1>Bold</h1>\n');
    expect((await listVariants(root)).some((m) => m.id === variant)).toBe(false);
    expect((await listProposals(root))[0].state).toBe(ProposalState.Accepted);
    expect(await inbox.ready()).toEqual([]);
  });

  it('accept refuses and names the file when it changed since', async () => {
    const { root, inbox } = await project();
    writeFileSync(join(root, HERO), '<h1>Edited elsewhere</h1>\n');

    const out = await inbox.accept('p1');

    expect(out.ok).toBe(false);
    expect(out.ok === false && out.reason).toContain(HERO);
    expect((await inbox.ready()).length).toBe(1);
    expect(readFileSync(join(root, HERO), 'utf8')).toBe('<h1>Edited elsewhere</h1>\n');
  });

  it('discard deletes the variant and settles the proposal', async () => {
    const { root, inbox, variant } = await project();

    await inbox.discard('p1');

    expect((await listVariants(root)).some((m) => m.id === variant)).toBe(false);
    expect((await listProposals(root))[0].state).toBe(ProposalState.Discarded);
  });

  it('is empty when the variant is gone', async () => {
    const { root, inbox, variant } = await project();
    await pageVariants({ root: () => root, upstream: () => null, supported: () => true, proxy: async () => ({ url: '', close: () => undefined }), write: async () => ({ ok: true }) as never }).discard(variant);

    expect(await inbox.ready()).toEqual([]);
  });
});

describe('data proposals in the inbox', () => {
  const dataProposal = { id: 'd1', agent: 'data', project: 'site', route: '/', line: 'content/team.json has no view yet', variant: '', signal: { kind: 'data-health', fingerprint: 'no-view:team' }, state: ProposalState.Ready, at: '2026-12-20T10:00:00.000Z', data: { finding: 'no-view', view: 'team', files: [{ path: '.feega/views/team.json', content: '{}\n' }] } };

  it('lists a data proposal that has no variant', async () => {
    const { root, inbox } = await project();
    await saveProposal(root, dataProposal);

    expect((await inbox.ready()).map((p) => p.id)).toContain('d1');
  });

  it('accept writes its files, and discard writes nothing', async () => {
    const { root, inbox } = await project();
    await saveProposal(root, dataProposal);
    await saveProposal(root, { ...dataProposal, id: 'd2', data: { ...dataProposal.data, view: 'other', files: [{ path: '.feega/views/other.json', content: '{}\n' }] } });

    await inbox.discard('d2');
    const out = await inbox.accept('d1');

    expect(out).toEqual({ ok: true });
    expect(readFileSync(join(root, '.feega/views/team.json'), 'utf8')).toBe('{}\n');
    expect(() => readFileSync(join(root, '.feega/views/other.json'))).toThrow();
    expect((await listProposals(root)).filter((p) => p.agent === 'data').map((p) => p.state).sort()).toEqual([ProposalState.Accepted, ProposalState.Discarded]);
  });
});

