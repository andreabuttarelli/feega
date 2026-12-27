import { SideTab } from './chat-layout';
import type { Views } from './pane-layout';

export type Tab = { id: string; kind: SideTab; arg: string | null; title: string; pinned: boolean; locale?: string };

export type BarTab = Tab & { views?: Views };

export type Entry = { key: string; label: string; hint?: string; title?: string };

export type ListItem = { key: string; label: string };

export type TabList = { name: string; items: ListItem[]; typed: boolean; extra: ListItem | null };

export enum Pick {
  Same = 'same',
  New = 'new',
  Typed = 'typed'
}

export type Saved = { tabs: Tab[]; active: string; closed: Tab[]; layout?: unknown; bar?: unknown };

const CLOSED_KEPT = 20;

let counter = 0;

export const newTab = (kind: SideTab, arg: string | null, title: string): Tab => ({ id: `tab${Date.now().toString(36)}${(counter += 1)}`, kind, arg, title, pinned: false });

export const ordered = <T extends Tab>(tabs: T[]): T[] => [...tabs.filter((tab) => tab.pinned), ...tabs.filter((tab) => !tab.pinned)];

export const pinned = (tabs: Tab[], id: string): Tab[] => ordered(tabs.map((tab) => (tab.id === id ? { ...tab, pinned: !tab.pinned } : tab)));

export const moved = <T extends Tab>(tabs: T[], dragged: string, onto: string): T[] => {
  const from = tabs.find((tab) => tab.id === dragged);
  const at = tabs.findIndex((tab) => tab.id === onto);
  if (!from || at < 0 || dragged === onto) {
    return tabs;
  }

  const rest = tabs.filter((tab) => tab.id !== dragged);

  return ordered([...rest.slice(0, at), { ...from, pinned: tabs[at].pinned }, ...rest.slice(at)]);
};

export type Closing = { tabs: Tab[]; active: string; gone: Tab | null; fresh: Tab | null };

export const closed = (tabs: Tab[], id: string, active: string, left: SideTab = SideTab.Page): Closing => {
  const at = tabs.findIndex((tab) => tab.id === id);
  if (at < 0) {
    return { tabs, active, gone: null, fresh: null };
  }

  const gone = tabs[at];
  const rest = tabs.filter((tab) => tab.id !== id);
  if (rest.length === 0) {
    const fresh = newTab(left, null, left);

    return { tabs: [fresh], active: fresh.id, gone, fresh };
  }

  return { tabs: rest, active: id === active ? rest[Math.min(at, rest.length - 1)].id : active, gone, fresh: null };
};

export const duplicated = (tabs: Tab[], id: string): { tabs: Tab[]; copy: Tab | null } => {
  const at = tabs.findIndex((tab) => tab.id === id);
  if (at < 0) {
    return { tabs, copy: null };
  }

  const copy = { ...newTab(tabs[at].kind, tabs[at].arg, tabs[at].title), pinned: false };

  return { tabs: [...tabs.slice(0, at + 1), copy, ...tabs.slice(at + 1)], copy };
};

export const onlyThis = (tabs: Tab[], id: string): Tab[] => tabs.filter((tab) => tab.id === id || tab.pinned);

export const remembered = (stack: Tab[], gone: Tab): Tab[] => (gone.kind === SideTab.Compare ? stack : [...stack, gone].slice(-CLOSED_KEPT));

export const reopened = (tabs: Tab[], stack: Tab[]): { tabs: Tab[]; stack: Tab[]; back: Tab | null } => {
  const last = stack[stack.length - 1];
  if (!last) {
    return { tabs, stack, back: null };
  }

  const back = { ...last, id: newTab(last.kind, null, '').id };

  return { tabs: [...tabs, back], stack: stack.slice(0, -1), back };
};

export const parsed = (text: string | null): Saved | null => {
  try {
    const saved = JSON.parse(text ?? 'null') as Saved | null;

    if (!saved || !Array.isArray(saved.tabs)) {
      return null;
    }
    const tabs = saved.tabs.filter((tab) => tab.kind !== SideTab.Compare);
    const active = tabs.some((tab) => tab.id === saved.active) ? saved.active : tabs[0]?.id;

    return tabs.length > 0 && active ? { ...saved, tabs, active, closed: (saved.closed ?? []).filter((tab) => tab.kind !== SideTab.Compare) } : null;
  } catch {
    return null;
  }
};
