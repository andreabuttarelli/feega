import type { Proposal } from '../proposals/proposal';
import { agentFor, type Signal, type SignalKind } from './signal';

export type ProposalRequest = { agent: string; signal: Signal };

export const keyOf = (kind: SignalKind | string, route: string, fingerprint: string): string => `${kind}:${route}:${fingerprint}`;

export const signalKey = (signal: Signal): string => keyOf(signal.kind, signal.route, signal.fingerprint);

export function gate(signals: Signal[], seen: { proposals: Proposal[]; requested: string[] }): ProposalRequest[] {
  const taken = new Set([...seen.requested, ...seen.proposals.map((p) => keyOf(p.signal.kind, p.route, p.signal.fingerprint))]);
  const requests: ProposalRequest[] = [];

  for (const signal of signals) {
    if (taken.has(signalKey(signal))) {
      continue;
    }
    taken.add(signalKey(signal));
    requests.push({ agent: agentFor(signal.kind), signal });
  }

  return requests;
}
