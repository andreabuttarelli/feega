import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { z } from 'zod';
import { listVariants } from '../../../packages/source-map/src/variants-store';
import type { DecisionBrief } from '../../../inspect/src/host/proposals/decision-brief';
import { ProposalState, type Proposal } from '../../../inspect/src/host/proposals/proposal';
import { listProposals, saveProposal } from '../../../inspect/src/host/proposals/proposal-store';
import type { Tool } from './tools';

const MANUAL = 'manual';
const ID_LENGTH = 8;
const WAITING = "waiting for the user's review in Overview";

const BRIEF = z
  .object({
    asks: z.string().describe('The decision as one short question'),
    onYes: z.string().describe('What happens the moment the user says yes'),
    consequences: z.string().describe('What is different afterwards, good and bad'),
    details: z.string().default('').describe('A longer explanation in Markdown')
  })
  .describe('What the user reads on the decision card. Plain words. State only what you did or checked.');

const statusOf = (p: Proposal): string => (p.state === ProposalState.Ready ? WAITING : `${p.state}${p.decidedAt ? ` by the user at ${p.decidedAt}` : ''}`);

type Offer = { variant: string; agent: string; line: string; ask?: string; name?: string; brief?: DecisionBrief };

export async function offerVariant(root: string, { variant, ...offer }: Offer): Promise<string> {
  const found = (await listVariants(root)).find((m) => m.id === variant);
  if (!found) {
    throw new Error(`no variant ${variant}`);
  }
  const open = (await listProposals(root)).find((p) => offer.ask !== undefined && p.variant === variant && p.state === ProposalState.Ready);
  const id = open?.id ?? randomUUID().slice(0, ID_LENGTH);
  await saveProposal(root, { id, project: basename(root), route: found.routes[0] ?? '/', variant, signal: { kind: MANUAL, fingerprint: variant }, state: ProposalState.Ready, at: new Date().toISOString(), ...offer });

  return id;
}

export function proposalTools(root: string): Record<string, Tool> {
  return {
    feega_proposal_create: {
      description: 'Offer a finished page variant to the user as a proposal in the Feega Proposals inbox: one line saying what changed, ready to accept or discard. Nothing is applied until the user accepts. Make the variant first with feega_variant_create and feega_variant_write.',
      input: { variant: z.string().describe('Variant id, from feega_variant_create or feega_variant_list'), agent: z.string().describe('Name of the agent offering it, e.g. Designer'), line: z.string().describe('One line: what changed and why'), brief: BRIEF.optional() },
      run: async ({ variant, agent, line, brief }: Offer) => ({ id: await offerVariant(root, { variant, agent, line, brief }), status: WAITING })
    },
    feega_proposal_list: {
      description: 'The proposals of this project and their state: ready, accepted, discarded or failed.',
      input: {},
      run: async () => ({ proposals: (await listProposals(root)).map((p) => ({ id: p.id, agent: p.agent, route: p.route, line: p.line, variant: p.variant, state: p.state, status: statusOf(p), decidedAt: p.decidedAt })) })
    }
  };
}
