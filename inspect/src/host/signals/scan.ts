import { listProposals } from '../proposals/proposal-store';
import { gate, signalKey, type ProposalRequest } from './gate';
import { detect, type Baseline, type Facts } from './signal';
import { loadSignals, saveSignals } from './signal-store';

export type Gather = (baseline: Baseline | null) => Promise<Facts>;

export async function scan(root: string, gather: Gather): Promise<ProposalRequest[]> {
  const state = await loadSignals(root);
  const facts = await gather(state.baseline);
  const requests = gate(detect(facts), { proposals: await listProposals(root), requested: state.requested });

  await saveSignals(root, { baseline: { head: facts.head, routes: facts.routes }, requested: [...state.requested, ...requests.map((r) => signalKey(r.signal))], pending: [...state.pending, ...requests] });

  return requests;
}
