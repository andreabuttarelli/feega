import { SideTab } from './chat-layout';

export type Tab = { id: string; kind: SideTab; arg: string | null; title: string; pinned: boolean };

export type Entry = { key: string; label: string; hint?: string };

let counter = 0;

export const newTab = (kind: SideTab, arg: string | null, title: string): Tab => ({ id: `tab${(counter += 1)}`, kind, arg, title, pinned: false });

export const ordered = (tabs: Tab[]): Tab[] => [...tabs.filter((tab) => tab.pinned), ...tabs.filter((tab) => !tab.pinned)];

export const pinned = (tabs: Tab[], id: string): Tab[] => ordered(tabs.map((tab) => (tab.id === id ? { ...tab, pinned: !tab.pinned } : tab)));

export const moved = (tabs: Tab[], dragged: string, onto: string): Tab[] => {
  const from = tabs.find((tab) => tab.id === dragged);
  const at = tabs.findIndex((tab) => tab.id === onto);
  if (!from || at < 0 || dragged === onto) {
    return tabs;
  }

  const rest = tabs.filter((tab) => tab.id !== dragged);

  return ordered([...rest.slice(0, at), { ...from, pinned: tabs[at].pinned }, ...rest.slice(at)]);
};

export const closed = (tabs: Tab[], id: string, active: string): { tabs: Tab[]; active: string } => {
  const at = tabs.findIndex((tab) => tab.id === id);
  const rest = tabs.filter((tab) => tab.id !== id);
  if (rest.length === 0 || id !== active) {
    return { tabs: rest.length ? rest : tabs, active };
  }

  return { tabs: rest, active: rest[Math.min(at, rest.length - 1)].id };
};
