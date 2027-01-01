import type { DeskTab, DeskTabAsk, DeskTabs } from '../../../inspect/src/webview/project-menu';

export type TabRequests = {
  ask: (project: string, act: DeskTabAsk['act'], tab: string) => DeskTabAsk | null;
  take: (project: string) => DeskTabAsk[];
  park: (project: string) => void;
  move: (from: string, to: string) => void;
  forget: (project: string) => void;
};

export const tabRequests = (): TabRequests => {
  const ready = new Set<string>();
  const held = new Map<string, DeskTabAsk[]>();

  const hold = (project: string, ask: DeskTabAsk) => {
    held.set(project, [...(held.get(project) ?? []), ask]);
  };

  return {
    ask(project, act, tab) {
      const ask: DeskTabAsk = { act, tab };
      if (ready.has(project)) {
        return ask;
      }
      hold(project, ask);

      return null;
    },
    take(project) {
      ready.add(project);
      const asks = held.get(project) ?? [];
      held.delete(project);

      return asks;
    },
    park(project) {
      ready.delete(project);
    },
    move(from, to) {
      if (ready.delete(from)) {
        ready.add(to);
      }
      const asks = held.get(from);
      if (asks) {
        held.set(to, [...asks, ...(held.get(to) ?? [])]);
        held.delete(from);
      }
    },
    forget(project) {
      ready.delete(project);
      held.delete(project);
    }
  };
};

export const closeTabIn = (tabs: DeskTab[], active: string, id: string): { tabs: DeskTab[]; active: string } => {
  const at = tabs.findIndex((tab) => tab.id === id);
  if (at < 0) {
    return { tabs, active };
  }
  const next = tabs.filter((tab) => tab.id !== id);
  if (active !== id) {
    return { tabs: next, active };
  }
  const picked = next[at] ?? next[at - 1] ?? next[0];

  return { tabs: next, active: picked?.id ?? '' };
};

export const stateText = (state: unknown): string => JSON.stringify(state);

export const stateChanged = (last: string, next: unknown): boolean => stateText(next) !== last;

export const viewsChanged = (previous: DeskTabs | null | undefined, next: DeskTabs): boolean => stateText(previous ?? null) !== stateText(next);
