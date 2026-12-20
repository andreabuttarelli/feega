import { isAbsolute } from 'node:path';

export const LINK_SCHEME = 'feega:';

const PROPOSAL_HOST = 'proposal';
const ID = /^[\w-]+$/;

export type ProposalTarget = { dir: string; id: string };

export const proposalLink = (dir: string, id: string): string => `feega://${PROPOSAL_HOST}?${new URLSearchParams({ dir, id })}`;

export const proposalTargetOf = (raw: string): ProposalTarget | null => {
  try {
    const url = new URL(raw);
    const dir = url.searchParams.get('dir') ?? '';
    const id = url.searchParams.get('id') ?? '';
    if (url.protocol !== LINK_SCHEME || url.hostname !== PROPOSAL_HOST || !isAbsolute(dir) || !ID.test(id)) {
      return null;
    }

    return { dir, id };
  } catch {
    return null;
  }
};
