import { AgentState } from '../agents/agent-state';
import type { FoundView } from '../agents/agent-import/found';

export const SEARCH_FROM = 10;

export enum View {
  List = 'list',
  Import = 'import',
  Review = 'review'
}

export enum Toggle {
  Eye = 'eye',
  Power = 'power'
}

export const MENU = {
  title: 'Agents',
  search: 'Search agents',
  importMany: 'Import agents',
  ignored: 'Ignored',
  back: 'Back'
};

export const TOGGLE_TIP: Record<Toggle, Record<'on' | 'off', string>> = {
  [Toggle.Eye]: { on: 'Hide from sidebar', off: 'Show in sidebar' },
  [Toggle.Power]: { on: 'Turn off', off: 'Turn on' }
};

export const GROUP_LABEL: Record<AgentState, string | null> = {
  [AgentState.Active]: null,
  [AgentState.Hidden]: 'Hidden',
  [AgentState.Off]: 'Off'
};

const GROUPS = [AgentState.Active, AgentState.Hidden, AgentState.Off];

export const ordered = <T extends { state?: AgentState }>(defs: T[]): T[] => GROUPS.flatMap((group) => defs.filter((def) => (def.state ?? AgentState.Active) === group));

export const after = (state: AgentState, toggle: Toggle): AgentState => {
  if (toggle === Toggle.Power) {
    return state === AgentState.Off ? AgentState.Active : AgentState.Off;
  }

  return state === AgentState.Active ? AgentState.Hidden : AgentState.Active;
};

export const importTitle = (found: FoundView[]): string => {
  const labels = [...new Set(found.map((each) => each.appLabel))];

  return labels.length === 1 ? `Import from ${labels[0]}` : MENU.importMany;
};

export const matches = (query: string, name: string, text: string): boolean => {
  const needle = query.trim().toLowerCase();

  return needle === '' || `${name} ${text}`.toLowerCase().includes(needle);
};

export const stepped = (count: number, at: number, key: string): number => {
  if (count === 0) {
    return -1;
  }
  if (key === 'Home') {
    return 0;
  }
  if (key === 'End') {
    return count - 1;
  }
  if (at < 0) {
    return key === 'ArrowUp' ? count - 1 : 0;
  }

  return Math.min(count - 1, Math.max(0, at + (key === 'ArrowDown' ? 1 : -1)));
};
