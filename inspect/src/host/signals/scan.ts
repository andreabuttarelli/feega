import { listProposals } from '../proposals/proposal-store';
import { gate, signalKey, type ProposalRequest } from './gate';
import { detect, type Baseline, type Facts } from './signal';
import { loadSignals, saveSignals } from './signal-store';

export type Gather = (baseline: Baseline | null) => Promise<Facts>;

export type Handle = (requests: ProposalRequest[]) => Promise<ProposalRequest[]>;

export async function scan(root: string, gather: Gather, handle?: Handle): Promise<ProposalRequest[]> {
  const state = await loadSignals(root);
  const facts = await gather(state.baseline);
  const requests = gate(detect(facts), { proposals: await listProposals(root), requested: state.requested });

  await saveSignals(root, { baseline: { head: facts.head, routes: facts.routes }, requested: [...state.requested, ...requests.map((r) => signalKey(r.signal))], pending: [...state.pending, ...requests] });

  const handled = new Set((await handle?.(requests) ?? []).map((r) => signalKey(r.signal)));
  if (handled.size > 0) {
    const kept = await loadSignals(root);
    await saveSignals(root, { ...kept, pending: kept.pending.filter((r) => !handled.has(signalKey(r.signal))) });
  }

  return requests;
}
