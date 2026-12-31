import { isAbsolute, resolve } from 'node:path';

export const LINK_SCHEME = 'feega:';

const PROPOSAL_HOST = 'proposal';
const ID = /^[\w-]+$/;
const NETWORK_FOLDER = /^[\\/]{2}/;

export type ProposalTarget = { dir: string; id: string };

export const proposalLink = (dir: string, id: string): string => `feega://${PROPOSAL_HOST}?${new URLSearchParams({ dir, id })}`;

export const proposalTargetOf = (raw: string): ProposalTarget | null => {
  try {
    const url = new URL(raw);
    const dir = url.searchParams.get('dir') ?? '';
    const id = url.searchParams.get('id') ?? '';
    if (url.protocol !== LINK_SCHEME || url.hostname !== PROPOSAL_HOST || !isAbsolute(dir) || NETWORK_FOLDER.test(dir) || !ID.test(id)) {
      return null;
    }

    return { dir, id };
  } catch {
    return null;
  }
};

export const NOT_OPENED_HERE = 'This link points to a folder you have not opened in Feega yet. If you trust it, open it from the home first.';

export const knownProposal = ({ dir }: ProposalTarget, known: string[]): string | null => known.find((one) => resolve(one) === resolve(dir)) ?? null;
