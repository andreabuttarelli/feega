import { ProjectKind, type DeskTab, type MenuProject } from './project-menu';

export type TabGroup = { key: string; name: string; icon: string | null; branch: string | null; current: boolean; active: string; tabs: DeskTab[] };

export type FlatTab = { project: string; tab: string };

export enum TabMove {
  Next = 'next',
  Previous = 'previous',
  Close = 'close',
  Pick = 'pick'
}

export type TabShortcut = { move: TabMove; index?: number };

type Press = { key?: string; code?: string; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean };

export const openGroups = (projects: MenuProject[]): TabGroup[] =>
  projects
    .filter((project) => project.kind === ProjectKind.Open)
    .map((project) => ({
      key: project.key,
      name: project.name,
      icon: project.icon,
      branch: project.branch ?? null,
      current: project.current,
      active: project.activeTab ?? project.tabs?.[0]?.id ?? '',
      tabs: project.tabs ?? []
    }));

export const visibleGroups = (groups: TabGroup[]): TabGroup[] => groups.filter((group) => group.tabs.length > 0);

export const flatTabs = (groups: TabGroup[]): FlatTab[] => groups.flatMap((group) => group.tabs.map((tab) => ({ project: group.key, tab: tab.id })));

const digitOf = (event: Press): number | null => {
  const code = /^Digit([1-9])$/.exec(event.code ?? '');
  if (code) {
    return Number(code[1]);
  }
  const key = /^([1-9])$/.exec(event.key ?? '');

  return key ? Number(key[1]) : null;
};

const bracketMove = (event: Press): TabMove | null => {
  if (event.code === 'BracketRight' || event.key === ']' || event.key === '}') {
    return TabMove.Next;
  }
  if (event.code === 'BracketLeft' || event.key === '[' || event.key === '{') {
    return TabMove.Previous;
  }

  return null;
};

const arrowMove = (event: Press): TabMove | null => {
  if (event.key === 'ArrowRight' || event.code === 'ArrowRight') {
    return TabMove.Next;
  }
  if (event.key === 'ArrowLeft' || event.code === 'ArrowLeft') {
    return TabMove.Previous;
  }

  return null;
};

export const tabShortcutOf = (event: Press): TabShortcut | null => {
  const mod = Boolean(event.metaKey || event.ctrlKey);
  const key = (event.key ?? '').toLowerCase();
  if (event.ctrlKey && !event.metaKey && !event.altKey && (key === 'tab' || event.code === 'Tab')) {
    return { move: event.shiftKey ? TabMove.Previous : TabMove.Next };
  }
  if (!mod) {
    return null;
  }
  if (!event.shiftKey && !event.altKey && (key === 'w' || event.code === 'KeyW')) {
    return { move: TabMove.Close };
  }
  if (!event.altKey && !event.shiftKey) {
    const digit = digitOf(event);

    return digit === null ? null : { move: TabMove.Pick, index: digit };
  }
  if (event.shiftKey && !event.altKey) {
    const move = bracketMove(event);

    return move === null ? null : { move };
  }
  if (event.altKey && !event.shiftKey) {
    const move = arrowMove(event);

    return move === null ? null : { move };
  }

  return null;
};

export const shortcutTarget = (groups: TabGroup[], activeProject: string | null, activeTab: string, shortcut: TabShortcut): FlatTab | null => {
  const flat = flatTabs(groups);
  if (shortcut.move === TabMove.Pick) {
    return flat[(shortcut.index ?? 1) - 1] ?? null;
  }
  const at = flat.findIndex((one) => one.project === activeProject && one.tab === activeTab);
  if (shortcut.move === TabMove.Close) {
    return activeTab ? { project: activeProject ?? '', tab: activeTab } : flat[at] ?? null;
  }
  if (flat.length === 0) {
    return null;
  }
  const step = shortcut.move === TabMove.Next ? 1 : -1;
  const from = at >= 0 ? at : (shortcut.move === TabMove.Next ? -1 : flat.length);
  const next = (from + step + flat.length) % flat.length;

  return flat[next] ?? null;
};
