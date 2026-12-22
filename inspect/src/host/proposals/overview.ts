import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { listVariants, overrideOf, overridesOf } from '../../../../packages/source-map/src/variants-store';
import { fileDiffOf } from '../change-diff';
import type { ProposalRequest } from '../signals/gate';
import { loadReadings } from '../signals/readings';
import { loadSignals } from '../signals/signal-store';
import { sourcesOf, type SourceStatus } from '../signals/sources';
import type { Proposal } from './proposal';

export type ProposalShape = { routes: string[]; files: number; added?: number; removed?: number };

async function linesOf(root: string, variant: string, files: string[]): Promise<{ added: number; removed: number }> {
  const diffs = await Promise.all(
    files.map(async (path) => {
      const before = await readFile(join(root, path), 'utf8').catch(() => '');

      return fileDiffOf({ path, before, after: (await overrideOf(root, variant, path)) ?? '' });
    })
  );

  return { added: diffs.reduce((sum, diff) => sum + (diff?.added ?? 0), 0), removed: diffs.reduce((sum, diff) => sum + (diff?.removed ?? 0), 0) };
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
    const files = await overridesOf(root, proposal.variant);
    shape[proposal.id] = { routes: manifest?.routes ?? [proposal.route], files: files.length, ...(await linesOf(root, proposal.variant, files)) };
  }

  return { decided, suggestions: (await loadSignals(root)).pending, sources: sourcesOf(await loadReadings(root)), shape };
}
