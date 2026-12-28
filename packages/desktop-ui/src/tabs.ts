export type BaseTab = { id: string; pinned?: boolean };

export type SizedTab = { id: string; width: number };

const CLOSED_KEPT = 20;
const ICON_TAB = 40;
const TAB_GAP = 4;
const REST_BUTTON = 36;

export const orderedTabs = <T extends BaseTab>(tabs: T[]): T[] => [...tabs.filter((tab) => tab.pinned), ...tabs.filter((tab) => !tab.pinned)];

export const pinnedTabs = <T extends BaseTab>(tabs: T[], id: string): T[] => orderedTabs(tabs.map((tab) => (tab.id === id ? { ...tab, pinned: !tab.pinned } : tab)));

export const movedTabs = <T extends BaseTab>(tabs: T[], dragged: string, onto: string): T[] => {
  const from = tabs.find((tab) => tab.id === dragged);
  const at = tabs.findIndex((tab) => tab.id === onto);
  if (!from || at < 0 || dragged === onto) {
    return tabs;
  }

  const rest = tabs.filter((tab) => tab.id !== dragged);

  return orderedTabs([...rest.slice(0, at), { ...from, pinned: Boolean(tabs[at].pinned) }, ...rest.slice(at)]);
};

export const onlyThisTab = <T extends BaseTab>(tabs: T[], id: string): T[] => tabs.filter((tab) => tab.id === id || tab.pinned);

export const closeTab = <T extends BaseTab>(tabs: T[], id: string, active: string | null): { tabs: T[]; active: string | null; gone: T | null } => {
  const at = tabs.findIndex((tab) => tab.id === id);
  if (at < 0) {
    return { tabs, active, gone: null };
  }

  const gone = tabs[at];
  const rest = tabs.filter((tab) => tab.id !== id);
  if (rest.length === 0) {
    return { tabs: [], active: null, gone };
  }

  const next = id === active ? rest[Math.min(at, rest.length - 1)].id : active;

  return { tabs: rest, active: next, gone };
};

export const rememberedTabs = <T>(stack: T[], gone: T, keep = CLOSED_KEPT): T[] => [...stack, gone].slice(-keep);

export function fittedTabs(tabs: SizedTab[], active: string, room: number): { small: string[]; rest: string[] } {
  const small: string[] = [];
  const rest: string[] = [];
  const spare = tabs.filter((tab) => tab.id !== active).reverse();
  let taken = tabs.reduce((sum, tab) => sum + tab.width + TAB_GAP, -TAB_GAP);

  for (const tab of spare) {
    if (taken <= room) {
      return { small, rest };
    }

    taken -= Math.max(0, tab.width - ICON_TAB);
    small.push(tab.id);
  }

  for (const tab of spare) {
    if (taken + (rest.length > 0 ? REST_BUTTON : 0) <= room) {
      return { small, rest };
    }

    taken -= Math.min(tab.width, ICON_TAB) + TAB_GAP;
    rest.push(tab.id);
  }

  return { small, rest };
}
