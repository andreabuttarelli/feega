import { applyPlan, listVariants, overridesOf } from '../../../../packages/source-map/src/variants-store';
import { fileDiffOf } from '../change-diff';
import type { ProposalRequest } from '../signals/gate';
import { loadReadings } from '../signals/readings';
import { loadSignals } from '../signals/signal-store';
import { sourcesOf, type SourceStatus } from '../signals/sources';
import type { Proposal } from './proposal';

export type ProposalShape = { routes: string[]; files: number; added?: number; removed?: number; stale?: string[] };

async function shapeOf(root: string, variant: string, routes: string[]): Promise<ProposalShape> {
  const files = (await overridesOf(root, variant)).length;
  const plan = await applyPlan(root, variant);
  if (!plan.ok) {
    return { routes, files, stale: plan.conflicts };
  }

  const diffs = plan.changes.map((change) => fileDiffOf(change));

  return { routes, files, added: diffs.reduce((sum, diff) => sum + (diff?.added ?? 0), 0), removed: diffs.reduce((sum, diff) => sum + (diff?.removed ?? 0), 0) };
}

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
    shape[proposal.id] = await shapeOf(root, proposal.variant, manifest?.routes ?? [proposal.route]);
  }

  return { decided, suggestions: (await loadSignals(root)).pending, sources: sourcesOf(await loadReadings(root)), shape };
}
