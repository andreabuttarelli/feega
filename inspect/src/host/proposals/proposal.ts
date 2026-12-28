import type { Finding } from '@feega/live-edit/turn-findings';
import type { GoalChange } from '../../goals/goals';
import { briefFrom, type DecisionBrief } from './decision-brief';

export enum ProposalState {
  Ready = 'ready',
  Accepted = 'accepted',
  Discarded = 'discarded',
  Failed = 'failed'
}

export type ProposalSignal = { kind: string; fingerprint: string };

export type ProposedFile = { path: string; content: string; base?: string | null };

export type DataProposal = { finding: string; view: string; files: ProposedFile[]; goal?: GoalChange; was?: string };

export type DesignCheck = { findings: Finding[]; why: string };

export type PartTitle = { file: string; line: number; title: string };

export type Proposal = { id: string; agent: string; project: string; route: string; line: string; variant: string; signal: ProposalSignal; state: ProposalState; at: string; sees?: string; brief?: DecisionBrief; decidedAt?: string; data?: DataProposal; check?: DesignCheck; parts?: PartTitle[]; chat?: string; ask?: string; name?: string };

const NEXT: Record<ProposalState, ProposalState[]> = {
  [ProposalState.Ready]: [ProposalState.Accepted, ProposalState.Discarded, ProposalState.Failed],
  [ProposalState.Accepted]: [ProposalState.Ready],
  [ProposalState.Discarded]: [ProposalState.Ready],
  [ProposalState.Failed]: []
};

export const proposalFile = (id: string): string => `${id}.json`;

export const moveTo = (proposal: Proposal, state: ProposalState, decidedAt?: string): Proposal | null => (NEXT[proposal.state].includes(state) ? { ...proposal, state, decidedAt } : null);

export const serializeProposal = (proposal: Proposal): string => `${JSON.stringify(proposal, null, 2)}\n`;

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

const isTitle = (value: Partial<PartTitle> | null): value is PartTitle => isText(value?.file) && isText(value?.title) && Number.isInteger(value?.line);

const titlesFrom = (raw: unknown): PartTitle[] => (Array.isArray(raw) ? raw.filter(isTitle) : []);

export function parseProposal(text: string): Proposal | null {
  try {
    const raw = JSON.parse(text) as Partial<Proposal> | null;
    const states = Object.values(ProposalState) as string[];
    const variant = raw?.data ? 'data' : raw?.variant;
    if (!raw || ![raw.id, raw.agent, raw.project, raw.route, raw.line, variant, raw.at].every(isText) || !states.includes(raw.state as string) || !isText(raw.signal?.kind) || !isText(raw.signal?.fingerprint)) {
      return null;
    }

    const { brief: given, parts: titled, ...rest } = raw;
    const brief = briefFrom(given);
    const parts = titlesFrom(titled);

    return { ...rest, ...(brief ? { brief } : {}), ...(parts.length ? { parts } : {}) } as Proposal;
  } catch {
    return null;
  }
}
