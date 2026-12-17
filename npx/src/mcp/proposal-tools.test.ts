import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createVariant } from '../../../packages/source-map/src/variants-store';
import { ProposalState } from '../../../inspect/src/host/proposals/proposal';
import { listProposals, saveProposal } from '../../../inspect/src/host/proposals/proposal-store';
import { proposalTools } from './proposal-tools';

const DECIDED_AT = '2026-12-17T11:00:00.000Z';
const WAITING = "waiting for the user's review in Overview";

async function offered() {
  const root = mkdtempSync(join(tmpdir(), 'proposal-tools-'));
  const made = await createVariant(root, { name: 'Bold', routes: ['/'] });
  const tools = proposalTools(root);
  const created = (await tools.feega_proposal_create.run({ variant: made.id, agent: 'Designer', line: 'Bolder hero' })) as { id: string; status: string };

  return { root, tools, created };
}

describe('proposal tools', () => {
  it('say a new proposal waits for the review in Overview', async () => {
    const { created } = await offered();

    expect(created.status).toContain(WAITING);
  });

  it('list the waiting status of each proposal', async () => {
    const { tools } = await offered();
    const { proposals } = (await tools.feega_proposal_list.run({})) as { proposals: { status: string }[] };

    expect(proposals[0].status).toContain(WAITING);
  });

  it('list that the user decided and when', async () => {
    const { root, tools } = await offered();
    const [saved] = await listProposals(root);
    await saveProposal(root, { ...saved, state: ProposalState.Accepted, decidedAt: DECIDED_AT });
    const { proposals } = (await tools.feega_proposal_list.run({})) as { proposals: { state: string; decidedAt?: string; status: string }[] };

    expect(proposals[0]).toMatchObject({ state: 'accepted', decidedAt: DECIDED_AT });
    expect(proposals[0].status).toContain('accepted');
  });
});
