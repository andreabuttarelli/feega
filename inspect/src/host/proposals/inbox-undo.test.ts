import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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


describe('discarding', () => {
  it('says so when the proposal is gone', async () => {
    const { inbox } = await project();

    const out = await inbox.discard('nope');

    expect(out.ok === false && out.reason).toMatch(/gone/i);
  });

  it('refuses with the reason when the variant cannot be thrown away, and the proposal stays ready', async () => {
    const { root, variant } = await project();
    const failing = proposalInbox(() => root, { has: async () => true, apply: async () => ({ ok: true }), discard: async () => Promise.reject(new Error('Disk is read only')) });

    const out = await failing.discard('p1');

    expect(out).toEqual({ ok: false, reason: 'Disk is read only' });
    expect((await failing.ready()).map((p) => p.id)).toEqual(['p1']);
    expect((await listVariants(root)).some((m) => m.id === variant)).toBe(true);
  });
});

describe('undoing a decision', () => {
  it('undo of a yes puts the files back and the proposal returns ready', async () => {
    const { root, inbox, variant } = await project();
    await inbox.accept('p1');

    expect(await inbox.undo('p1')).toEqual({ ok: true });

    expect(readFileSync(join(root, HERO), 'utf8')).toBe('<h1>Hi</h1>\n');
    expect((await listVariants(root)).some((m) => m.id === variant)).toBe(true);
    expect((await listProposals(root))[0].state).toBe(ProposalState.Ready);
    expect((await inbox.ready()).map((p) => p.id)).toEqual(['p1']);
  });

  it('undo of a yes says so when someone changed the file since', async () => {
    const { root, inbox } = await project();
    await inbox.accept('p1');
    writeFileSync(join(root, HERO), '<h1>Mine</h1>\n');

    const out = await inbox.undo('p1');

    expect(out.ok === false && out.reason).toContain(HERO);
    expect(readFileSync(join(root, HERO), 'utf8')).toBe('<h1>Mine</h1>\n');
    expect((await listProposals(root))[0].state).toBe(ProposalState.Accepted);
  });

  it('undo of a no brings the variant back', async () => {
    const { root, inbox, variant } = await project();
    await inbox.discard('p1');

    expect(await inbox.undo('p1')).toEqual({ ok: true });

    expect((await listVariants(root)).some((m) => m.id === variant)).toBe(true);
    expect((await inbox.ready()).map((p) => p.id)).toEqual(['p1']);
  });

  it('undo of a data yes removes the file it created', async () => {
    const { root, inbox } = await project();
    await saveProposal(root, { id: 'd1', agent: 'data', project: 'site', route: '/', line: 'No view yet', variant: '', signal: { kind: 'data-health', fingerprint: 'x' }, state: ProposalState.Ready, at: '2026-12-20T10:00:00.000Z', data: { finding: 'no-view', view: 'team', files: [{ path: '.feega/views/team.json', content: '{}\n' }] } });
    await inbox.accept('d1');

    expect(await inbox.undo('d1')).toEqual({ ok: true });

    expect(() => readFileSync(join(root, '.feega/views/team.json'))).toThrow();
  });

  it('undo of a yes deletes a file the proposal created, it does not leave it empty', async () => {
    const { root, inbox, variant } = await project();
    await writeOverride(root, variant, 'src/New.svelte', '<p>New</p>\n');
    await inbox.accept('p1');

    await inbox.undo('p1');

    expect(existsSync(join(root, 'src/New.svelte'))).toBe(false);
  });

  it('has nothing to undo for a proposal that was never decided', async () => {
    const { inbox } = await project();

    expect((await inbox.undo('p1')).ok).toBe(false);
  });
});
