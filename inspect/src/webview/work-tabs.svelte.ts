import { SideTab } from './chat-layout';
import type { Tab } from './tab-bar';

export const work = $state<{ tabs: Tab[]; active: string; wide: boolean }>({ tabs: [], active: '', wide: false });

type Handlers = { go: (kind: SideTab) => void; widen: () => void };

let handlers: Handlers = { go: () => undefined, widen: () => undefined };

export const bindWork = (next: Handlers) => {
  handlers = next;
};

export const activeKind = (): SideTab | null => work.tabs.find((tab) => tab.id === work.active)?.kind ?? null;

export const pinnedKinds = (): SideTab[] => work.tabs.filter((tab) => tab.pinned).map((tab) => tab.kind);

export const goKind = (kind: SideTab) => handlers.go(kind);

export const toggleWide = () => handlers.widen();
