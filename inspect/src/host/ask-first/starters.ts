import type { Sender } from '../../messages';
import type { RoutineEvent } from '../routines/routine';
import type { ProposalRequest } from '../signals/gate';

export enum Starter {
  Fixes = 'fixes',
  Team = 'team',
  Signal = 'signal',
  Routine = 'routine'
}

export type Finding = { key: string; text: string; many?: string; route: string | null };

export type Task = { text: string; by: Sender };

export type Offer =
  | { starter: Starter.Fixes; agent: string; findings: Finding[]; payload: Task }
  | { starter: Starter.Team; agent: string; findings: Finding[]; payload: Task }
  | { starter: Starter.Signal; agent: string; findings: Finding[]; payload: { request: ProposalRequest } }
  | { starter: Starter.Routine; agent: string; findings: Finding[]; payload: { id: string; event: RoutineEvent } };

export type Runners = {
  task: (agent: string, text: string, by: Sender) => Promise<void>;
  wake: (request: ProposalRequest) => Promise<void>;
  routine: (id: string, event: RoutineEvent) => Promise<void>;
};

export type Start = { ack: string; run: () => Promise<void> };

type Copy = { fallback: number; say: (findings: Finding[]) => string; ask: (findings: Finding[]) => string };

const SHOWN = 3;
const STARTED = 'On it.';

const plural = (count: number): string => (count === 1 ? 'thing' : 'things');

const grouped = (findings: Finding[]): Finding[][] => [...new Set(findings.map((one) => one.text))].map((text) => findings.filter((one) => one.text === text));

function counted(group: Finding[]): string {
  const [{ text, many }] = group;
  if (group.length === 1) {
    return text;
  }

  return many ? `${group.length} ${many}` : `${text} (${group.length} times)`;
}

export const listed = (findings: Finding[], joint = ', '): string => grouped(findings).map(counted).join(joint);

const objectOf = (count: number): string => (count === 1 ? 'it' : 'them');

function foundLine(findings: Finding[]): string {
  const routes = [...new Set(findings.flatMap((one) => (one.route === null ? [] : [one.route])))];
  const where = routes.length === 1 ? ` on ${routes[0]}` : routes.length > 1 ? ` across ${routes.length} pages` : '';
  const groups = grouped(findings);
  if (groups.length === 1 && findings.length > 1 && findings[0].many) {
    return `Found ${counted(findings)}${where}.`;
  }

  const shown = groups.slice(0, SHOWN).flat();
  const left = findings.length - shown.length;

  return `Found ${findings.length} ${plural(findings.length)}${where}: ${listed(shown)}${left > 0 ? ` and ${left} more` : ''}.`;
}

export const COPY: Record<Starter, Copy> = {
  [Starter.Fixes]: { fallback: 30_000, say: foundLine, ask: (findings) => `Fix ${objectOf(findings.length)}?` },
  [Starter.Team]: { fallback: 40_000, say: (findings) => `I would start with ${listed(findings, ' and ')}.`, ask: () => 'Go ahead?' },
  [Starter.Signal]: { fallback: 40_000, say: (findings) => `Noticed ${listed(findings)}.`, ask: () => 'Want me to look into it?' },
  [Starter.Routine]: { fallback: 50_000, say: (findings) => `${listed(findings)}.`, ask: () => 'Run it?' }
};

const budgeted = (text: string, budget: string): string => `${text}\n\nBudget: about ${budget}. If you would go past it, stop and warn the user first.`;

export function startOf(offer: Offer, budget: string, run: Runners): Start {
  switch (offer.starter) {
    case Starter.Fixes:
    case Starter.Team:
      return { ack: STARTED, run: () => run.task(offer.agent, budgeted(offer.payload.text, budget), offer.payload.by) };
    case Starter.Signal:
      return { ack: `${STARTED} I will come back with a proposal to review.`, run: () => run.wake(offer.payload.request) };
    case Starter.Routine:
      return { ack: STARTED, run: () => run.routine(offer.payload.id, offer.payload.event) };
  }
}
