import type { AgentDef } from '../agents/agent-def';
import type { ChatRow, HostMessage } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import { chatDock } from './chat-dock.svelte';
import { WINDOW_STATES, Frame, RailMark } from './chat-window-states';
import * as model from './chat-windows';
import type { ChatState } from './ai-state.svelte';
import type { Edge, Rect, Side } from './window-geometry';

const MAX_WINDOWS = 12;
const LIVE_CAP = 6;
const STORE_WAIT_MS = 4000;

export type WindowDeps = { tohost: (message: HostMessage) => void; chats: () => ChatRow[]; area: () => Rect; avoid: () => number; changed: () => void };

export const needsYou = (store: ChatState | null): boolean => {
  const last = store?.items.at(-1);

  return last?.kind === ItemKind.Permission && last.answer === undefined;
};

const slugsOf = (list: model.ChatWindow[]): string[] => [...new Set(list.map((one) => one.slug))];

type Delivery = (store: ChatState) => void;

export function chatWindows({ tohost, chats, area, avoid, changed }: WindowDeps) {
  let windows = $state<model.Windows>(model.EMPTY);
  const unheld = () => chats().filter((chat) => !windows.list.some((one) => one.chat === chat.id));
  const chatStores = chatDock({ tohost, chats: unheld, cap: () => Math.max(MAX_WINDOWS, windows.list.length) });
  const startedAt = new Map<string, number>();
  let waitingForArea: model.Saved | null = null;
  const deliveries = new Map<string, Delivery[]>();
  const clear = (): Rect => ({ ...area(), w: Math.max(0, area().w - avoid()) });

  const apply = (next: model.Windows) => {
    windows = next;
    changed();
  };

  const settled = (id: string): boolean => {
    const store = chatStores.store(id);

    return store === null || store.chat !== null || Date.now() - (startedAt.get(id) ?? 0) > STORE_WAIT_MS;
  };

  function sync(defs: AgentDef[]) {
    const gone = windows.list.filter((one) => !defs.some((def) => def.slug === one.slug)).length;
    defs.length > 0 && gone > 0 && apply(model.forget(windows, defs.map((def) => def.slug)));

    model.releasable(windows, chatStores.slugs, LIVE_CAP).forEach(leave);
    flush();
    const held = model.holding(windows, (id) => chatStores.store(id)?.chat ?? null);
    held !== windows && apply(held);

    const wanted = windows.list.filter((one) => WINDOW_STATES[one.state].frame !== Frame.Hidden || chatStores.store(one.id) !== null);
    const pending = wanted.filter((one) => chatStores.store(one.id) === null);
    if (pending.length === 0 || !wanted.every((one) => settled(one.id))) {
      return;
    }
    const next = pending[0];
    const def = defs.find((each) => each.slug === next.slug);
    if (def) {
      startedAt.set(next.id, Date.now());
      load(next, def);
    }
  }

  function load(one: model.ChatWindow, def: AgentDef) {
    const saved = chats().find((chat) => chat.id === one.chat);
    const copy = one.id !== one.slug;
    copy && !saved ? chatStores.fresh(one.id, def) : chatStores.show(one.id, def, saved?.id);
  }

  function openFor(def: AgentDef): string {
    apply(model.open(windows, def.slug, clear()));

    return model.windowOf(windows, def.slug);
  }

  function reveal(chat: string): string | null {
    const holder = windows.list.find((one) => one.chat === chat);
    if (!holder) {
      return null;
    }
    apply(model.focus(model.restore(windows, holder.id), holder.id));

    return holder.id;
  }

  function flush() {
    [...deliveries].forEach(([id, waiting]) => {
      const store = chatStores.store(id);
      if (store === null || store.chat === null) {
        return;
      }
      deliveries.delete(id);
      waiting.forEach((deliver) => deliver(store));
    });
  }

  function fit() {
    if (area().w <= 0) {
      return;
    }
    windows = waitingForArea ? model.restoredFrom(waitingForArea, area(), clear()) : model.change(windows, area(), clear());
    waitingForArea = null;
  }

  function leave(id: string) {
    chatStores.store(id) && chatStores.close(id);
    startedAt.delete(id);
  }

  return {
    get list() {
      return windows.list;
    },
    get order() {
      return windows.order;
    },
    get insets() {
      return model.canvasInsets(windows, area());
    },
    get dockWidth() {
      return windows.width;
    },
    get visible() {
      return slugsOf(windows.list.filter((one) => WINDOW_STATES[one.state].frame !== Frame.Hidden));
    },
    get visibleChats() {
      return windows.list.filter((one) => WINDOW_STATES[one.state].frame !== Frame.Hidden).flatMap((one) => chatStores.store(one.id)?.chat ?? []);
    },
    get expanded() {
      return model.expandedId(windows);
    },
    get front() {
      return windows.list.find((one) => one.id === model.frontId(windows))?.slug ?? null;
    },
    get frontId() {
      return model.frontId(windows);
    },
    get waiting() {
      return slugsOf(windows.list.filter((one) => needsYou(chatStores.store(one.id))));
    },
    get minimised() {
      return slugsOf(windows.list.filter((one) => WINDOW_STATES[one.state].rail === RailMark.Minimised));
    },
    get progress() {
      return [windows.list.map((one) => `${one.id}:${one.state}`), chatStores.slugs, windows.list.map((one) => chatStores.store(one.id)?.chat ?? null)];
    },
    store: (id: string) => (chatStores.slugs.includes(id) ? chatStores.store(id) : null),
    frame: (one: model.ChatWindow) => model.frameOf(one, area()),
    sync,
    open: openFor,
    pick: (def: AgentDef) => apply(model.pick(windows, def.slug, clear())),
    deliver: (def: AgentDef, deliver: Delivery) => {
      const id = openFor(def);
      deliveries.set(id, [...(deliveries.get(id) ?? []), deliver]);
      flush();
    },
    reveal,
    openChat: (def: AgentDef, chat: string) => {
      const holder = reveal(chat);
      chatStores.show(holder ?? openFor(def), def, chat);
    },
    get preview() {
      return model.previewing(windows);
    },
    showPreview: (on: boolean) => apply(model.withPreview(windows, on)),
    fresh: (def: AgentDef, agent?: string) => {
      apply(model.beside(windows, def.slug, clear()));
      chatStores.fresh(model.windowOf(windows, def.slug), def, agent);
    },
    closeAgent: (slug: string) => {
      const own = windows.list.filter((one) => one.slug === slug).map((one) => one.id);
      own.forEach(leave);
      apply(own.reduce(model.close, windows));
    },
    focus: (id: string) => apply(model.focus(windows, id)),
    minimise: (id: string) => apply(model.minimise(windows, id)),
    restore: (id: string) => apply(model.restore(windows, id)),
    expand: (id: string) => apply(model.expand(windows, id)),
    collapse: (id: string) => apply(model.collapse(windows, id)),
    close: (id: string) => (leave(id), apply(model.close(windows, id))),
    move: (id: string, dx: number, dy: number) => apply(model.move(windows, id, dx, dy, area())),
    resize: (id: string, edge: Edge, dx: number, dy: number) => apply(model.resize(windows, id, edge, dx, dy, area())),
    width: (id: string, px: number) => apply(model.resized(windows, id, px, clear())),
    dock: (id: string, side: Side.Left | Side.Right) => apply(model.dock(windows, id, side, clear())),
    float: (id: string, at: { x: number; y: number }) => apply(model.float(windows, id, at, area())),
    fit,
    saved: () => waitingForArea ?? model.savedOf(windows),
    restoreFrom: (saved: model.Saved | undefined) => {
      waitingForArea = saved ?? null;
      windows = model.EMPTY;
      fit();
    }
  };
}
