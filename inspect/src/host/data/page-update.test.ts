import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyDataProposal } from '../proposals/data-apply';
import { listProposals } from '../proposals/proposal-store';
import { ProposalState } from '../proposals/proposal';
import { dashboardStore } from './dashboard-store';
import { PageWrite, updatePage } from './page-update';

const page = (text: string, over: object = {}) => ({ kind: 'page', title: 'Q4 report', blocks: [{ kind: 'markdown', text }], ...over });

async function project(first: object) {
  const root = mkdtempSync(join(tmpdir(), 'page-update-'));
  await dashboardStore(root).save('q4', first);
  const ports = { root, now: () => '2026-12-20T10:00:00Z', newId: () => 'abc123' };

  return { root, ports };
}

const fileText = (root: string) => readFileSync(join(root, '.feega/views/q4.json'), 'utf8');

describe('an agent updating a page', () => {
  it('leaves the page alone and offers the new version as a proposal', async () => {
    const { root, ports } = await project(page('old'));

    const done = await updatePage(ports, 'q4', page('new'));

    expect(done).toEqual({ ok: true, write: PageWrite.Proposed, id: 'q4', proposal: 'abc123' });
    expect(fileText(root)).toContain('old');
    expect(await listProposals(root)).toMatchObject([{ id: 'abc123', state: ProposalState.Ready, line: 'Q4 report has an update waiting', data: { view: 'q4', finding: 'page-update', files: [{ path: '.feega/views/q4.json' }] } }]);
  });

  it('writes the new version when the user marked the page as auto-update', async () => {
    const { root, ports } = await project(page('old', { autoUpdate: true }));

    const done = await updatePage(ports, 'q4', page('new'));

    expect(done).toEqual({ ok: true, write: PageWrite.Saved, id: 'q4' });
    expect(fileText(root)).toContain('new');
    expect(await listProposals(root)).toEqual([]);
  });

  it('never lets the agent turn auto-update on for itself', async () => {
    const { root, ports } = await project(page('old'));

    await updatePage(ports, 'q4', page('new', { autoUpdate: true }));

    expect(JSON.parse((await listProposals(root))[0].data!.files[0].content)).not.toHaveProperty('autoUpdate', true);
  });

  it('keeps auto-update when an agent rewrites an auto-update page', async () => {
    const { root, ports } = await project(page('old', { autoUpdate: true }));

    await updatePage(ports, 'q4', page('new'));

    expect(JSON.parse(fileText(root))).toHaveProperty('autoUpdate', true);
  });

  it('refuses a spec the store would refuse, and proposes nothing', async () => {
    const { root, ports } = await project(page('old'));

    const done = await updatePage(ports, 'q4', { kind: 'page', title: 'x', blocks: [{ kind: 'script' }] });

    expect(done).toMatchObject({ ok: false, problem: expect.stringMatching(/blocks\[0\].kind/) });
    expect(await listProposals(root)).toEqual([]);
  });

  it('accepting the proposal writes the page', async () => {
    const { root, ports } = await project(page('old'));
    await updatePage(ports, 'q4', page('new'));
    const [proposal] = await listProposals(root);

    expect(await applyDataProposal(root, proposal)).toEqual({ ok: true });
    expect(fileText(root)).toContain('new');
  });

  it('does not write over a page the user edited after the proposal', async () => {
    const { root, ports } = await project(page('old'));
    await updatePage(ports, 'q4', page('new'));
    const [proposal] = await listProposals(root);
    writeFileSync(join(root, '.feega/views/q4.json'), JSON.stringify(page('mine')));

    const out = await applyDataProposal(root, proposal);

    expect(out).toMatchObject({ ok: false });
    expect(fileText(root)).toContain('mine');
  });

  it('writes a view that is not a page straight away', async () => {
    const { root, ports } = await project({ title: 'Plain', blocks: [{ kind: 'markdown', text: 'old' }] });

    const done = await updatePage(ports, 'q4', { title: 'Plain', blocks: [{ kind: 'markdown', text: 'new' }] });

    expect(done).toMatchObject({ ok: true, write: PageWrite.Saved });
    expect(fileText(root)).toContain('new');
  });
});
