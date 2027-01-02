import { closeTab, movedTabs, onlyThisTab, orderedTabs, pinnedTabs, rememberedTabs } from '../../../packages/desktop-ui/src/tabs';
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

let counter = 0;

export const newTab = (kind: SideTab, arg: string | null, title: string): Tab => ({ id: `tab${Date.now().toString(36)}${(counter += 1)}`, kind, arg, title, pinned: false });

export const ordered = orderedTabs;

export const pinned = pinnedTabs;

export const moved = movedTabs;

export type Closing = { tabs: Tab[]; active: string; gone: Tab | null; fresh: Tab | null };

export const closed = (tabs: Tab[], id: string, active: string): Closing => {
  const result = closeTab(tabs, id, active);

  return { tabs: result.tabs, active: result.active ?? '', gone: result.gone, fresh: null };
};

export const duplicated = (tabs: Tab[], id: string): { tabs: Tab[]; copy: Tab | null } => {
  const at = tabs.findIndex((tab) => tab.id === id);
  if (at < 0) {
    return { tabs, copy: null };
  }

  const copy = { ...newTab(tabs[at].kind, tabs[at].arg, tabs[at].title), pinned: false };

  return { tabs: [...tabs.slice(0, at + 1), copy, ...tabs.slice(at + 1)], copy };
};

export const onlyThis = onlyThisTab;

export const remembered = (stack: Tab[], gone: Tab): Tab[] => (gone.kind === SideTab.Compare ? stack : rememberedTabs(stack, gone));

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
    const closed = (saved.closed ?? []).filter((tab) => tab.kind !== SideTab.Compare);
    if (tabs.length === 0) {
      return { ...saved, tabs: [], active: '', closed };
    }
    const active = tabs.find((tab) => tab.id === saved.active)?.id ?? tabs[0].id;

    return { ...saved, tabs, active, closed };
  } catch {
    return null;
  }
};
