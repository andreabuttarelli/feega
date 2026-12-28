import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { applyPlan } from '../../../../packages/source-map/src/variants-store';
import type { Applied } from '../page-variants';
import { billingOf, type AcpId } from '../ai/acp-agents';
import { allowedByDefault } from '../ai/helper-choice';
import { resolveGoal } from '../goals/goal-proposal';
import { applyDataProposal } from './data-apply';
import { ProposalState, moveTo, type Proposal } from './proposal';
import { listProposals, saveProposal } from './proposal-store';
import { changedSince, dropUndo, keepUndo, readUndo, restoreVariant, type UndoFile } from './undo-store';

export type InboxVariants = {
  has: (id: string) => Promise<boolean>;
  apply: (id: string) => Promise<Applied>;
  discard: (id: string) => Promise<void>;
};

const GONE = 'The proposal is gone';
const NOTHING_TO_UNDO = 'There is nothing to undo here';

const read = (path: string): Promise<string | null> => readFile(path, 'utf8').catch(() => null);

export function proposalInbox(root: () => string, variants: InboxVariants, now: () => string = () => new Date().toISOString(), allows: (provider: string) => boolean = (provider) => allowedByDefault(billingOf(provider as AcpId))) {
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

  async function writtenBy(proposal: Proposal): Promise<UndoFile[]> {
    if (proposal.data) {
      return Promise.all(proposal.data.files.map(async (file) => ({ path: file.path, before: await read(join(root(), file.path)), after: file.content })));
    }
    const plan = await applyPlan(root(), proposal.variant);

    if (!plan.ok) {
      return [];
    }

    return Promise.all(plan.changes.map(async ({ path, after }) => ({ path, before: await read(join(root(), path)), after })));
  }

  async function accept(id: string): Promise<Applied> {
    const asked = (await ready()).find((p) => p.id === id);
    if (!asked) {
      return { ok: false, reason: GONE };
    }
    const resolved = asked.data?.goal ? await resolveGoal(root(), asked, allows) : { ok: true as const, proposal: asked };
    if (!resolved.ok) {
      return resolved;
    }
    const found = resolved.proposal;
    await keepUndo(root(), id, await writtenBy(found), found.data ? null : found.variant);
    const out = found.data ? await applyDataProposal(root(), found) : await variants.apply(found.variant);
    if (!out.ok) {
      await dropUndo(root(), id);

      return out;
    }
    await settle(id, ProposalState.Accepted);

    return out;
  }

  async function discard(id: string): Promise<Applied> {
    const found = (await listProposals(root())).find((p) => p.id === id);
    if (!found) {
      return { ok: false, reason: GONE };
    }

    try {
      if (!found.data && (await variants.has(found.variant))) {
        await keepUndo(root(), id, [], found.variant);
        await variants.discard(found.variant);
      }
      await settle(id, ProposalState.Discarded);
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : String(error) };
    }

    return { ok: true };
  }

  async function decided(): Promise<Proposal[]> {
    return (await listProposals(root())).filter((p) => p.state === ProposalState.Accepted || p.state === ProposalState.Discarded);
  }

  async function put(file: UndoFile): Promise<void> {
    const path = join(root(), file.path);
    if (file.before === null) {
      await rm(path, { force: true });

      return;
    }
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, file.before);
  }

  async function undo(id: string): Promise<Applied> {
    const found = (await decided()).find((p) => p.id === id);
    const files = found ? await readUndo(root(), id) : null;
    if (!found || !files) {
      return { ok: false, reason: NOTHING_TO_UNDO };
    }

    for (const file of files) {
      const moved = (await read(join(root(), file.path))) !== file.after;
      if (found.state === ProposalState.Accepted && moved) {
        return { ok: false, reason: changedSince(file.path) };
      }
    }
    for (const file of files) {
      await put(file);
    }
    if (!found.data) {
      await restoreVariant(root(), id, found.variant);
    }
    await settle(id, ProposalState.Ready);
    await dropUndo(root(), id);

    return { ok: true };
  }

  return { ready, decided, accept, discard, undo };
}
