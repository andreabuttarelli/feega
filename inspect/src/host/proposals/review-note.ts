import { ProposalState, type Proposal } from './proposal';

const DECIDED = [ProposalState.Accepted, ProposalState.Discarded];

const waitingLine = (p: Proposal): string => `- ${p.id}: ${p.line} (${p.route})`;

export function reviewNote(proposals: Proposal[], since: string, told: Set<string>): string | null {
  const waiting = proposals.filter((p) => p.state === ProposalState.Ready);
  const decided = proposals.filter((p) => DECIDED.includes(p.state) && (p.decidedAt ?? '') >= since && !told.has(p.id));
  decided.forEach((p) => told.add(p.id));

  const lines = [
    ...(waiting.length > 0 ? ["Proposals waiting for the user's review in Overview, not applied:", ...waiting.map(waitingLine)] : []),
    ...decided.map((p) => `Proposal ${p.id} ${p.state} by the user at ${p.decidedAt}.`)
  ];

  return lines.length > 0 ? lines.join('\n') : null;
}
