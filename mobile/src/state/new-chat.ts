import { AgentState, type Provider, type StartTarget, type TeamAgent } from '../transport/types';
import { stateOf } from './agent-menu';

const CLOUD_PROVIDER = 'feega';
const CLOUD_NAME = 'Feega Cloud';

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

const PROVIDER_ORDER = ['claude', 'codex', 'opencode', 'gemini', 'antigravity', 'cursor', 'copilot', 'kimi'];

const rankOf = (provider: Provider): number => {
  const rank = PROVIDER_ORDER.indexOf(provider.id);

  return rank === -1 ? PROVIDER_ORDER.length : rank;
};

const inOrder = (providers: Provider[]): Provider[] => [...providers].sort((a, b) => rankOf(a) - rankOf(b));

export const choicesOf = (team: TeamAgent[], providers: Provider[], query: string): Choice[] =>
  [...team.filter((agent) => stateOf(agent) !== AgentState.Off).map(teamChoice), ...inOrder(providers.filter((provider) => provider.installed)).map(providerChoice)].filter((choice) => matches(query, choice));

type Used = { slug?: string | null; agent: string; updatedAt: number };

const idOf = (chat: Used): string => (chat.slug ? `${ChoiceKind.Team}:${chat.slug}` : `${ChoiceKind.Provider}:${chat.agent}`);

export const suggested = (choices: Choice[], chats: Used[]): Choice | null => {
  const latest = [...chats].sort((a, b) => b.updatedAt - a.updatedAt).map(idOf);
  const last = latest.map((id) => choices.find((choice) => choice.id === id)).find((choice) => choice);

  return last ?? choices[0] ?? null;
};

const LEAD_SLUG = 'designer';

export const leadOf = (team: TeamAgent[], providers: Provider[], chats: Used[], project: string | undefined): Choice | null => {
  if (!project) {
    return suggested(choicesOf([], providers, ''), chats.map((chat) => ({ ...chat, slug: null })));
  }

  const choices = choicesOf(team, providers, '');

  return choices.find((choice) => choice.target.slug === LEAD_SLUG) ?? suggested(choices, chats);
};

export const modelLine = (provider: string, providers: Provider[], last: Record<string, string>): string => {
  const found = providers.find((one) => one.id === provider);
  const name = provider === CLOUD_PROVIDER ? CLOUD_NAME : (found?.label ?? '');

  return [name, found?.model ?? last[provider]].filter(Boolean).join(' · ');
};

export const searchable = (count: number): boolean => count > SEARCH_FROM_CHOICES;

export const remembered = (choices: Choice[], id: string | null): Choice | null => choices.find((choice) => choice.id === id) ?? null;
