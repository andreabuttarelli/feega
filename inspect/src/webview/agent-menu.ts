import { AgentState } from '../agents/agent-state';

export const SEARCH_FROM = 10;

export const MENU = {
  title: 'Agents',
  search: 'Search agents',
  yours: 'Your agents',
  toImport: 'To import',
  hint: 'Feega never imports by itself. Open one to read its instructions first.'
};

export const STATE_LABEL: Record<AgentState, string> = {
  [AgentState.Active]: 'Active',
  [AgentState.Hidden]: 'Hidden',
  [AgentState.Off]: 'Off'
};

export const matches = (query: string, name: string, text: string): boolean => {
  const needle = query.trim().toLowerCase();

  return needle === '' || `${name} ${text}`.toLowerCase().includes(needle);
};

export const sourceOf = (source: string | undefined): string => (source ? `Imported from ${source}` : 'Made in Feega');
