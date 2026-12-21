import { listVariants, overridesOf } from '../../../../packages/source-map/src/variants-store';
import type { ProposalRequest } from '../signals/gate';
import { loadReadings } from '../signals/readings';
import { loadSignals } from '../signals/signal-store';
import { sourcesOf, type SourceStatus } from '../signals/sources';
import type { Proposal } from './proposal';

export type ProposalShape = { routes: string[]; files: number };

export type ProposalOverview = { decided: Proposal[]; suggestions: ProposalRequest[]; sources: SourceStatus[]; shape: Record<string, ProposalShape> };

export async function overviewOf(root: string, ready: Proposal[], decided: Proposal[]): Promise<ProposalOverview> {
  const manifests = await listVariants(root);
  const shape: Record<string, ProposalShape> = {};

  for (const proposal of ready) {
    if (proposal.data) {
      shape[proposal.id] = { routes: [], files: proposal.data.files.length };
      continue;
    }
    const manifest = manifests.find((m) => m.id === proposal.variant);
    shape[proposal.id] = { routes: manifest?.routes ?? [proposal.route], files: (await overridesOf(root, proposal.variant)).length };
  }

  return { decided, suggestions: (await loadSignals(root)).pending, sources: sourcesOf(await loadReadings(root)), shape };
}
