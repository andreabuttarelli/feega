import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { z } from 'zod';
import { proposeGoal } from '../../../inspect/src/host/goals/goal-proposal';
import { GoalOp, Term, type GoalChange } from '../../../inspect/src/goals/goals';
import { listVariants } from '../../../packages/source-map/src/variants-store';
import type { DecisionBrief } from '../../../inspect/src/host/proposals/decision-brief';
import { ProposalState, type PartTitle, type Proposal } from '../../../inspect/src/host/proposals/proposal';
import { listProposals, saveProposal } from '../../../inspect/src/host/proposals/proposal-store';
import type { Tool } from './tools';

export const GOAL_INSTRUCTIONS = 'When the user states a project goal, propose it with feega_variant proposal_create and goal. With it, consider the connected apps it needs, a view that shows its data, and a routine with the cheapest capable model the user allows; tell the user and put them in the same proposal.';

const MANUAL = 'manual';
const ID_LENGTH = 8;
const NEEDS_ONE = 'Give a variant or a goal.';
const WAITING = "waiting for the user's review in Overview";

const BRIEF = z
  .object({
    asks: z.string().describe('The decision as one short question'),
    onYes: z.string().describe('What happens the moment the user says yes'),
    consequences: z.string().describe('What is different afterwards, good and bad'),
    details: z.string().default('').describe('A longer explanation in Markdown')
  })
  .describe('What the user reads on the decision card. Plain words. State only what you did or checked.');

const CHANGES = z
  .array(z.object({ file: z.string().describe('Project path'), line: z.number().int().describe('A line of the change in the variant file, from 1'), title: z.string().describe('What this change does, a few words') }))
  .describe('A title for each change, so the user can keep or remove them one by one. Changes that share a title are kept or removed together.');

const GOAL = z
  .object({
    op: z.enum(GoalOp),
    id: z.string().optional().describe('Id of the goal, for change, close and review'),
    text: z.string().optional().describe('The goal in one short sentence'),
    term: z.enum(Term).optional(),
    apps: z.array(z.string()).optional().describe('Connected app slugs the goal needs; the user connects them'),
    view: z.object({ id: z.string(), spec: z.record(z.string(), z.unknown()) }).optional().describe('A view that keeps the goal data visible, as for feega_view_create; real data only'),
    routine: z.object({ name: z.string(), agent: z.string(), prompt: z.string(), trigger: z.record(z.string(), z.unknown()), provider: z.string().optional(), model: z.string().optional() }).optional().describe('A routine the goal needs, with the cheapest model that does the job well, from feega_delegate list; a stronger one only for planning or hard problems')
  })
  .describe('Propose a project goal change instead of a variant; nothing changes until the user says yes');

const statusOf = (p: Proposal): string => (p.state === ProposalState.Ready ? WAITING : `${p.state}${p.decidedAt ? ` by the user at ${p.decidedAt}` : ''}`);

type Offer = { variant: string; agent: string; line: string; ask?: string; name?: string; brief?: DecisionBrief; parts?: PartTitle[] };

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
      description: 'Offer a finished page variant to the user as a proposal in the Feega Proposals inbox: one line saying what changed, ready to accept or discard. Nothing is applied until the user accepts. Make the variant first with feega_variant_create and feega_variant_write. With goal instead of variant it proposes a change to the project goals.',
      input: { variant: z.string().optional().describe('Variant id, from feega_variant_create or feega_variant_list'), goal: GOAL.optional(), agent: z.string().describe('Name of the agent offering it, e.g. Designer'), line: z.string().describe('One line: what changed and why, naming the project goal it serves'), brief: BRIEF.optional(), changes: CHANGES.optional() },
      run: async ({ variant, goal, agent, line, brief, changes }: Partial<Offer> & { changes?: PartTitle[]; goal?: GoalChange; agent: string; line: string }) => {
        if (goal) {
          const out = await proposeGoal(root, goal, { agent, line });
          if (!out.ok) {
            throw new Error(out.reason);
          }

          return { id: out.proposal.id, status: WAITING };
        }
        if (!variant) {
          throw new Error(NEEDS_ONE);
        }

        return { id: await offerVariant(root, { variant, agent, line, brief, ...(changes?.length ? { parts: changes } : {}) }), status: WAITING };
      }
    },
    feega_proposal_list: {
      description: 'The proposals of this project and their state: ready, accepted, discarded or failed.',
      input: {},
      run: async () => ({ proposals: (await listProposals(root)).map((p) => ({ id: p.id, agent: p.agent, route: p.route, line: p.line, variant: p.variant, state: p.state, status: statusOf(p), decidedAt: p.decidedAt })) })
    }
  };
}
