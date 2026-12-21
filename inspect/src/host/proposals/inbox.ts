import type { Applied } from '../page-variants';
import { applyDataProposal } from './data-apply';
import { ProposalState, moveTo, type Proposal } from './proposal';
import { listProposals, saveProposal } from './proposal-store';

export type InboxVariants = {
  has: (id: string) => Promise<boolean>;
  apply: (id: string) => Promise<Applied>;
  discard: (id: string) => Promise<void>;
};

const GONE = 'The proposal is gone';

export function proposalInbox(root: () => string, variants: InboxVariants, now: () => string = () => new Date().toISOString()) {
  async function ready(): Promise<Proposal[]> {
    const open = (await listProposals(root())).filter((p) => p.state === ProposalState.Ready);
    const present = await Promise.all(open.map((p) => (p.data ? true : variants.has(p.variant))));

    return open.filter((_, index) => present[index]);
  }

  async function settle(id: string, state: ProposalState): Promise<void> {
    const found = (await listProposals(root())).find((p) => p.id === id);
    const moved = found && moveTo(found, state, now());
    if (moved) {
      await saveProposal(root(), moved);
    }
  }

  async function accept(id: string): Promise<Applied> {
    const found = (await ready()).find((p) => p.id === id);
    if (!found) {
      return { ok: false, reason: GONE };
    }
    const out = found.data ? await applyDataProposal(root(), found) : await variants.apply(found.variant);
    if (out.ok) {
      await settle(id, ProposalState.Accepted);
    }

    return out;
  }

  async function discard(id: string): Promise<void> {
    const found = (await listProposals(root())).find((p) => p.id === id);
    if (found && !found.data && (await variants.has(found.variant))) {
      await variants.discard(found.variant);
    }
    await settle(id, ProposalState.Discarded);
  }

  async function decided(): Promise<Proposal[]> {
    return (await listProposals(root())).filter((p) => p.state === ProposalState.Accepted || p.state === ProposalState.Discarded);
  }

  return { ready, decided, accept, discard };
}
