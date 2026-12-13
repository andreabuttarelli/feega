import { Origin, type Problem } from './problem-pins';

export enum ProblemAction {
  Agent = 'agent',
  Text = 'text',
  Link = 'link',
  Ignore = 'ignore',
  Restore = 'restore'
}

export const ACTION_LABEL: Record<ProblemAction, string> = {
  [ProblemAction.Agent]: 'Ask agent to fix',
  [ProblemAction.Text]: 'Fix text',
  [ProblemAction.Link]: 'Link',
  [ProblemAction.Ignore]: 'Ignore',
  [ProblemAction.Restore]: 'Restore'
};

type Offer = (problem: Problem) => ProblemAction[];

const OFFERS: Record<Origin, Offer> = {
  [Origin.Check]: () => [ProblemAction.Agent],
  [Origin.Persona]: () => [ProblemAction.Agent],
  [Origin.Design]: () => [ProblemAction.Agent],
  [Origin.Copy]: (problem) => (problem.copy?.fixed ? [ProblemAction.Text, ProblemAction.Agent] : [ProblemAction.Agent]),
  [Origin.Drift]: (problem) => (problem.drift ? [ProblemAction.Link, ProblemAction.Agent] : [ProblemAction.Agent])
};

export const actionsOf = (problem: Problem): ProblemAction[] => (problem.ignored ? [ProblemAction.Restore] : [...OFFERS[problem.origin](problem), ProblemAction.Ignore]);

export type Roles = { primary: ProblemAction | null; secondary: ProblemAction | null; tertiary: ProblemAction | null };

const DIRECT: ProblemAction[] = [ProblemAction.Text, ProblemAction.Link];

const TERTIARY: ProblemAction[] = [ProblemAction.Ignore, ProblemAction.Restore];

export function rolesOf(problem: Problem): Roles {
  const actions = actionsOf(problem);
  const tertiary = actions.find((action) => TERTIARY.includes(action)) ?? null;
  const direct = actions.find((action) => DIRECT.includes(action)) ?? null;
  const agent = actions.includes(ProblemAction.Agent) ? ProblemAction.Agent : null;

  return { primary: direct ?? agent, secondary: direct ? agent : null, tertiary };
}
