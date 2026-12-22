import { AgentState, type TeamAgent, type Thread } from '../transport/types';

export const SEARCH_FROM = 10;

export enum Toggle {
  Eye = 'eye',
  Power = 'power'
}

const GROUPS: { state: AgentState; label: string | null }[] = [
  { state: AgentState.Active, label: null },
  { state: AgentState.Hidden, label: 'Hidden' },
  { state: AgentState.Off, label: 'Off' }
];

export const stateOf = (agent: Pick<TeamAgent, 'state'>): AgentState => agent.state ?? AgentState.Active;

const matches = (query: string, agent: TeamAgent): boolean => {
  const needle = query.trim().toLowerCase();

  return needle === '' || `${agent.name} ${agent.role}`.toLowerCase().includes(needle);
};

export type Group = { label: string | null; agents: TeamAgent[] };

export const groupsOf = (agents: TeamAgent[], query: string): Group[] =>
  GROUPS.map(({ state, label }) => ({ label, agents: agents.filter((agent) => stateOf(agent) === state && matches(query, agent)) })).filter((group) => group.agents.length > 0);

export const afterToggle = (state: AgentState, toggle: Toggle): AgentState => {
  if (toggle === Toggle.Power) {
    return state === AgentState.Off ? AgentState.Active : AgentState.Off;
  }

  return state === AgentState.Active ? AgentState.Hidden : AgentState.Active;
};

type Pending = { working: boolean; queued: number; delegated: number };

const pendingOf = (slug: string, chats: Thread[]): Pending | null => {
  const own = chats.filter((chat) => chat.slug === slug);
  const ids = new Set(own.map((chat) => chat.id));
  const delegated = chats.filter((chat) => chat.running && chat.parent && ids.has(chat.parent)).length;
  const queued = own.reduce((sum, chat) => sum + (chat.queued ?? 0), 0);
  const working = own.some((chat) => chat.running);

  return working || queued > 0 || delegated > 0 ? { working, queued, delegated } : null;
};

export const offAsk = (slug: string, chats: Thread[]): string | null => {
  const pending = pendingOf(slug, chats);
  if (!pending) {
    return null;
  }

  const parts = [...(pending.working ? ['Working now'] : []), ...(pending.queued > 0 ? [`${pending.queued} queued`] : []), ...(pending.delegated > 0 ? [`${pending.delegated} delegated`] : [])];

  return `${parts.join(', ')}. Turn off after this reply?`;
};
