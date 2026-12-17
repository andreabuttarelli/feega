import { ProposalState, type Proposal } from './proposal';

const DECIDED = [ProposalState.Accepted, ProposalState.Discarded];

const waitingLine = (p: Proposal): string => `- ${p.id}: ${p.line} (${p.route})`;

export type WaitingRun = { id: string; summary: string; prompt: string };

const runLine = (run: WaitingRun): string => `- ${run.id}: ${run.summary || run.prompt} (agent run)`;

export function reviewNote(proposals: Proposal[], since: string, told: Set<string>, runs: WaitingRun[] = []): string | null {
  const waiting = proposals.filter((p) => p.state === ProposalState.Ready);
  const pending = [...waiting.map(waitingLine), ...runs.map(runLine)];
  const decided = proposals.filter((p) => DECIDED.includes(p.state) && (p.decidedAt ?? '') >= since && !told.has(p.id));
  decided.forEach((p) => told.add(p.id));

  const lines = [
    ...(pending.length > 0 ? ["Proposals waiting for the user's review in Overview, not applied:", ...pending] : []),
    ...decided.map((p) => `Proposal ${p.id} ${p.state} by the user at ${p.decidedAt}.`)
  ];

  return lines.length > 0 ? lines.join('\n') : null;
}
