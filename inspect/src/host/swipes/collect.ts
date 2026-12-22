import { orderDeck, type DeckCard, type Hush, type SwipeCard } from '../../../../packages/swipe-model/src';
import type { RunView } from '../agent-runs/run-view';
import type { Pending } from '../ask-first/book';
import type { ChangedField } from '../content/content-state';
import type { DesignFinding } from '../design-audit/design-audit';
import type { AgentFinding } from '../flow-record';
import type { ProposalShape } from '../proposals/overview';
import type { Proposal } from '../proposals/proposal';
import type { RoutineRow } from '../routines/rows';
import { fromDesignFinding, fromFailedRoutine, fromFlowFinding, fromGated, fromOffer, fromOutgoing, fromProposal, fromRun } from './cards';
import type { OutgoingMessage } from './outbox';

export type Waiting = {
  proposals: Proposal[];
  shapes: Record<string, ProposalShape>;
  runs: RunView[];
  offers: Pending[];
  gated: ChangedField[];
  flowFindings: { flow: string; finding: AgentFinding }[];
  designFindings: { agent: string; finding: DesignFinding }[];
  routines: RoutineRow[];
  outgoing: OutgoingMessage[];
};

const present = (card: SwipeCard | null): SwipeCard[] => (card ? [card] : []);

export function collectDeck(waiting: Waiting, hush: Hush, now: number): DeckCard[] {
  const cards: SwipeCard[] = [
    ...waiting.proposals.map((proposal) => fromProposal(proposal, waiting.shapes[proposal.id])),
    ...waiting.runs.flatMap((run) => present(fromRun(run, now))),
    ...waiting.offers.map(fromOffer),
    ...present(fromGated(waiting.gated, 'You', now)),
    ...waiting.flowFindings.map(({ flow, finding }) => fromFlowFinding(flow, finding, now)),
    ...waiting.designFindings.map(({ agent, finding }) => fromDesignFinding(finding, agent, now)),
    ...waiting.routines.flatMap((row) => present(fromFailedRoutine(row))),
    ...waiting.outgoing.flatMap((message) => present(fromOutgoing(message)))
  ];

  return orderDeck(cards, hush);
}
