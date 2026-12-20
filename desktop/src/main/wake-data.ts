import { basename } from 'node:path';
import { discardVariant, listVariants } from '../../../packages/source-map/src/variants-store';
import { proposalInbox } from '../../../inspect/src/host/proposals/inbox';
import { ProposalState } from '../../../inspect/src/host/proposals/proposal';
import { listProposals } from '../../../inspect/src/host/proposals/proposal-store';
import { runStatus, type RunInfo } from '../../../inspect/src/host/wake/run-status';
import { change, type Change, type WakeSettings } from '../../../inspect/src/host/wake/settings';
import { settingsStore } from '../../../inspect/src/host/wake/wake-host';
import type { Ready, TrayInput } from './tray-model';

const NO_APPLY = 'Accepting happens in the editor';

async function readyOf(dir: string): Promise<Ready[]> {
  const found = await listProposals(dir);

  return found.filter((p) => p.state === ProposalState.Ready).map((p) => ({ id: p.id, agent: p.agent, project: p.project || basename(dir), route: p.route, line: p.line, dir }));
}

export async function wakeView(dirs: string[], now: number): Promise<TrayInput> {
  const ready = (await Promise.all(dirs.map(readyOf))).flat();
  const runs = await Promise.all(dirs.map((dir) => runStatus(dir).read()));
  const settings = await Promise.all(dirs.map((dir) => settingsStore(dir).load()));

  return { ready, running: runs.find((run): run is RunInfo => run !== null) ?? null, paused: settings.some((s) => s.pausedUntil !== null && s.pausedUntil > now) };
}

export const discardProposal = (dir: string, id: string): Promise<void> =>
  proposalInbox(
    () => dir,
    {
      has: async (variant) => (await listVariants(dir)).some((m) => m.id === variant),
      apply: async () => ({ ok: false, reason: NO_APPLY }),
      discard: (variant) => discardVariant(dir, variant)
    }
  ).discard(id);

export const loadSettings = (dir: string): Promise<WakeSettings> => settingsStore(dir).load();

export async function changeSettings(dir: string, edit: Change, now: number): Promise<WakeSettings> {
  const store = settingsStore(dir);
  const next = change(await store.load(), edit, now);
  await store.save(next);

  return next;
}
