import { AgentState, type Provider, type StartTarget, type TeamAgent } from '../transport/types';
import { stateOf } from './agent-menu';

export const SEARCH_FROM_CHOICES = 10;

export enum ChoiceKind {
  Team = 'team',
  Provider = 'provider'
}

export type Choice = { id: string; kind: ChoiceKind; name: string; note: string; seed: string; target: StartTarget };

const teamChoice = (agent: TeamAgent): Choice => ({ id: `${ChoiceKind.Team}:${agent.slug}`, kind: ChoiceKind.Team, name: agent.name, note: agent.role, seed: agent.slug, target: { provider: agent.provider, slug: agent.slug } });

const providerChoice = (provider: Provider): Choice => ({ id: `${ChoiceKind.Provider}:${provider.id}`, kind: ChoiceKind.Provider, name: provider.label, note: '', seed: provider.id, target: { provider: provider.id } });

const matches = (query: string, choice: Choice): boolean => {
  const needle = query.trim().toLowerCase();

  return needle === '' || `${choice.name} ${choice.note}`.toLowerCase().includes(needle);
};

export const choicesOf = (team: TeamAgent[], providers: Provider[], query: string): Choice[] =>
  [...team.filter((agent) => stateOf(agent) !== AgentState.Off).map(teamChoice), ...providers.filter((provider) => provider.installed).map(providerChoice)].filter((choice) => matches(query, choice));

export const searchable = (count: number): boolean => count > SEARCH_FROM_CHOICES;

export const remembered = (choices: Choice[], id: string | null): Choice | null => choices.find((choice) => choice.id === id) ?? null;
