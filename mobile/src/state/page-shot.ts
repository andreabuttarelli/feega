import type { Proposal } from '../transport/types';

export const shotOf = (proposals: Proposal[], project: string): string | null => proposals.findLast((proposal) => proposal.project === project)?.id ?? null;
