import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createVariant, listVariants, writeOverride } from '../../../../packages/source-map/src/variants-store';
import { fileEdits } from '../file-edits';
import { pageVariants } from '../page-variants';
import { overviewOf } from './overview';
import { proposalInbox } from './inbox';
import { ProposalState } from './proposal';
import { saveProposal } from './proposal-store';

const CSS = 'src/App.module.css';

const STYLE = ['.title {', '  font-size: 20px;', '}', '', '.card {', '  border-radius: 4px;', '}', '', '.footer {', '  color: gray;', '}', ''].join('\n');

const TITLE = (text: string) => text.replace('20px', '48px');
const CARD = (text: string) => text.replace('4px', '16px');
const FOOTER = (text: string) => text.replace('gray', 'black');

async function project() {
  const root = mkdtempSync(join(tmpdir(), 'accept-merge-'));
  mkdirSync(dirname(join(root, CSS)), { recursive: true });
  writeFileSync(join(root, CSS), STYLE);
  const holder: { variants?: ReturnType<typeof pageVariants> } = {};
  const edits = fileEdits(root, undefined, undefined, undefined, () => holder.variants?.active() ?? null);
  const variants = pageVariants({ root: () => root, upstream: () => null, supported: () => true, proxy: async () => ({ url: 'http://x', close: () => undefined }), write: edits.page });
  holder.variants = variants;
  const inbox = proposalInbox(() => root, { has: async (id) => (await listVariants(root)).some((m) => m.id === id), apply: variants.apply, discard: variants.discard });

  async function propose(id: string, content: string) {
    const made = await createVariant(root, { name: id, routes: ['/'] });
    await writeOverride(root, made.id, CSS, content);
    await saveProposal(root, { id, agent: 'Designer', project: 'site', route: '/', line: id, variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: `2026-12-22T10:00:0${id.length}.000Z` });
  }

  return { root, inbox, edits, propose, text: () => readFileSync(join(root, CSS), 'utf8') };
}

describe('accepting proposals one after the other', () => {
  it('keeps the work already in the project', async () => {
    const { inbox, propose, text } = await project();
    await propose('title', TITLE(STYLE));
    await propose('card', CARD(STYLE));
    await propose('foot', FOOTER(STYLE));

    expect(await inbox.accept('title')).toEqual({ ok: true });
    expect(await inbox.accept('card')).toEqual({ ok: true });
    expect(await inbox.accept('foot')).toEqual({ ok: true });

    expect(text()).toBe(FOOTER(CARD(TITLE(STYLE))));
  });

  it('shows the second proposal as only its own change once the first is in', async () => {
    const { root, inbox, propose } = await project();
    await propose('title', TITLE(STYLE));
    await propose('card', CARD(STYLE));
    await inbox.accept('title');

    const { shape } = await overviewOf(root, await inbox.ready(), []);

    expect(shape.card).toEqual({ routes: ['/'], files: 1, added: 1, removed: 1 });
  });

  it('refuses, with the reason, a proposal on lines that changed since, and keeps it open', async () => {
    const { inbox, propose, text } = await project();
    await propose('big', TITLE(STYLE));
    await propose('huge', STYLE.replace('20px', '72px'));
    await inbox.accept('big');

    const out = await inbox.accept('huge');

    expect(out).toMatchObject({ ok: false, reason: expect.stringContaining(CSS) });
    expect(text()).toBe(TITLE(STYLE));
    expect((await inbox.ready()).map((p) => p.id)).toEqual(['huge']);
  });

  it('undo of the second accept takes away only the second change', async () => {
    const { inbox, edits, propose, text } = await project();
    await propose('title', TITLE(STYLE));
    await propose('card', CARD(STYLE));
    await inbox.accept('title');
    await inbox.accept('card');

    expect(await edits.undo()).toMatchObject({ ok: true });

    expect(text()).toBe(TITLE(STYLE));
  });
});
