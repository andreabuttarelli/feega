import { CardKind as Kind, type Preview, type SwipeCard } from '../../../packages/swipe-model/src';
import { CardKind, ProposalState, type Proposal } from '../transport/types';

const YES: Record<Kind, string> = {
  [Kind.PageChange]: 'Apply to the project',
  [Kind.ContentChange]: 'Apply to the project',
  [Kind.AgentWork]: 'Bring it into your code',
  [Kind.Problem]: 'Ask your agent to fix it',
  [Kind.Offer]: 'Yes, go ahead',
  [Kind.Outside]: 'Send',
  [Kind.Choice]: 'This one'
};

const SHORT_YES: Record<Kind, string> = {
  [Kind.PageChange]: 'Apply',
  [Kind.ContentChange]: 'Apply',
  [Kind.AgentWork]: 'Apply',
  [Kind.Problem]: 'Fix it',
  [Kind.Offer]: 'Yes',
  [Kind.Outside]: 'Send',
  [Kind.Choice]: 'This one'
};

export const shortYes = (kind: Kind): string => SHORT_YES[kind];

const KIND_OF: Record<CardKind, Kind> = {
  [CardKind.Proposal]: Kind.PageChange,
  [CardKind.Run]: Kind.AgentWork,
  [CardKind.Note]: Kind.Offer
};

const WHY: Record<CardKind, string> = {
  [CardKind.Proposal]: 'Your agent noticed this',
  [CardKind.Run]: 'You asked for it',
  [CardKind.Note]: 'Your agent asks'
};

const GROUP_OF: Record<CardKind, (proposal: Proposal) => string> = {
  [CardKind.Proposal]: (proposal) => proposal.route,
  [CardKind.Run]: (proposal) => proposal.agent,
  [CardKind.Note]: (proposal) => proposal.id
};

const PREVIEW_OF: Record<CardKind, (proposal: Proposal) => Preview> = {
  [CardKind.Proposal]: (proposal) => ({ kind: Kind.PageChange, route: proposal.route, routes: [proposal.route], files: proposal.files }),
  [CardKind.Run]: (proposal) => ({ kind: Kind.AgentWork, summary: proposal.note ?? proposal.summary, pages: [], files: proposal.files, checks: null }),
  [CardKind.Note]: (proposal) => ({ kind: Kind.Offer, summary: proposal.summary, findings: [] })
};

export function cardOf(proposal: Proposal): SwipeCard {
  const kind = KIND_OF[proposal.kind];
  const { brief } = proposal;

  return { id: proposal.id, kind, agent: proposal.agent, title: brief?.asks ?? proposal.title, why: proposal.away ? `Waiting for ${proposal.away}` : WHY[proposal.kind], at: proposal.at ?? 0, groupKey: brief ? proposal.id : GROUP_OF[proposal.kind](proposal), yesLabel: YES[kind], preview: PREVIEW_OF[proposal.kind](proposal) };
}

const inView = (proposal: Proposal, project: string | null): boolean => proposal.kind !== CardKind.Proposal || project === null || proposal.project === project;

export const waiting = (rows: Proposal[], project: string | null): Proposal[] => rows.filter((row) => row.state === ProposalState.Ready && inView(row, project));
