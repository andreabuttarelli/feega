export enum ProposalState {
  Ready = 'ready',
  Accepted = 'accepted',
  Discarded = 'discarded',
  Failed = 'failed'
}

export type ProposalSignal = { kind: string; fingerprint: string };

export type Proposal = { id: string; agent: string; project: string; route: string; line: string; variant: string; signal: ProposalSignal; state: ProposalState; at: string; decidedAt?: string };

const NEXT: Record<ProposalState, ProposalState[]> = {
  [ProposalState.Ready]: [ProposalState.Accepted, ProposalState.Discarded, ProposalState.Failed],
  [ProposalState.Accepted]: [],
  [ProposalState.Discarded]: [],
  [ProposalState.Failed]: []
};

export const proposalFile = (id: string): string => `${id}.json`;

export const moveTo = (proposal: Proposal, state: ProposalState, decidedAt?: string): Proposal | null => (NEXT[proposal.state].includes(state) ? { ...proposal, state, decidedAt } : null);

export const serializeProposal = (proposal: Proposal): string => `${JSON.stringify(proposal, null, 2)}\n`;

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

export function parseProposal(text: string): Proposal | null {
  try {
    const raw = JSON.parse(text) as Partial<Proposal> | null;
    const states = Object.values(ProposalState) as string[];
    if (!raw || ![raw.id, raw.agent, raw.project, raw.route, raw.line, raw.variant, raw.at].every(isText) || !states.includes(raw.state as string) || !isText(raw.signal?.kind) || !isText(raw.signal?.fingerprint)) {
      return null;
    }

    return raw as Proposal;
  } catch {
    return null;
  }
}
