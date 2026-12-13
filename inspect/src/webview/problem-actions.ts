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
