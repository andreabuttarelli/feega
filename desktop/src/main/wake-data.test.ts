import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createVariant, listVariants } from '../../../packages/source-map/src/variants-store';
import { ProposalState } from '../../../inspect/src/host/proposals/proposal';
import { listProposals, saveProposal } from '../../../inspect/src/host/proposals/proposal-store';
import { runStatus } from '../../../inspect/src/host/wake/run-status';
import { settingsStore } from '../../../inspect/src/host/wake/wake-host';
import { changeSettings, discardProposal, wakeView } from './wake-data';

const folder = () => mkdtempSync(join(tmpdir(), 'wake-data-'));

async function offer(root: string, id: string) {
  const variant = await createVariant(root, { name: `v ${id}`, routes: ['/pricing'] });
  await saveProposal(root, { id, agent: 'Designer', project: 'shop', route: '/pricing', line: 'Fixed the hero', variant: variant.id, signal: { kind: 'new-commits', fingerprint: id }, state: ProposalState.Ready, at: '2026-12-20T10:00:00.000Z' });

  return variant.id;
}

describe('the wake view of the open projects', () => {
  it('collects ready proposals, the running agent and the pause state', async () => {
    const root = folder();
    await offer(root, 'a');
    await runStatus(root).set({ agent: 'Developer', line: 'new-commits on /' });
    await changeSettings(root, { pause: '1h' }, Date.parse('2026-12-20T10:00:00.000Z'));

    const view = await wakeView([root], Date.parse('2026-12-20T10:30:00.000Z'));

    expect(view.ready).toEqual([expect.objectContaining({ id: 'a', agent: 'Designer', route: '/pricing', line: 'Fixed the hero', dir: root })]);
    expect(view.running).toEqual({ agent: 'Developer', line: 'new-commits on /' });
    expect(view.paused).toBe(true);
  });

  it('is empty for a project with nothing going on', async () => {
    expect(await wakeView([folder()], Date.now())).toEqual({ ready: [], running: null, paused: false });
  });
});

describe('discarding from the tray', () => {
  it('deletes the variant and settles the proposal', async () => {
    const root = folder();
    await offer(root, 'a');

    await discardProposal(root, 'a');

    expect(await listVariants(root)).toEqual([]);
    expect((await listProposals(root)).map((p) => p.state)).toEqual([ProposalState.Discarded]);
  });
});

describe('changing settings from the screen', () => {
  it('writes the same wake.json the command line reads', async () => {
    const root = folder();

    await changeSettings(root, { budget: 6, tokens: 90_000 }, Date.now());

    const saved = await settingsStore(root).load();
    expect([saved.dailyBudget, saved.tokenCap]).toEqual([6, 90_000]);
  });
});
