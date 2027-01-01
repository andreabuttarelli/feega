import type { DeskTabAsk, DeskTabs } from '../../../inspect/src/webview/project-menu';

export type TabRequests = {
  ask: (project: string, act: DeskTabAsk['act'], tab: string) => DeskTabAsk | null;
  take: (project: string) => DeskTabAsk[];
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
    forget(project) {
      ready.delete(project);
      held.delete(project);
    }
  };
};

export const stateText = (state: unknown): string => JSON.stringify(state);

export const stateChanged = (last: string, next: unknown): boolean => stateText(next) !== last;

export const viewsChanged = (previous: DeskTabs | null | undefined, next: DeskTabs): boolean => stateText(previous ?? null) !== stateText(next);
