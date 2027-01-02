import type { AgentDef } from '../agents/agent-def';
import type { ChatRow, HostMessage } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import { chatDock } from './chat-dock.svelte';
import { WINDOW_STATES, Frame, RailMark } from './chat-window-states';
import * as model from './chat-windows';
import { openChats } from './open-chats.svelte';
import type { ChatState } from './ai-state.svelte';
import type { Edge, Rect, Side } from './window-geometry';

const MAX_WINDOWS = 12;
const LIVE_CAP = 6;
const STORE_WAIT_MS = 4000;

export type WindowDeps = { tohost: (message: HostMessage) => void; chats: () => ChatRow[]; listed: () => boolean; area: () => Rect; avoid: () => number; changed: () => void; first?: { slug: string; store: ChatState } };

export const needsYou = (store: ChatState | null): boolean => {
  const last = store?.items.at(-1);

  return last?.kind === ItemKind.Permission && last.answer === undefined;
};

type Delivery = (store: ChatState) => void;

export function chatWindows({ tohost, chats, listed, area, avoid, changed, first }: WindowDeps) {
  let windows = $state<model.Windows>(model.EMPTY);
  const chatStores = chatDock({ tohost, chats, listed, cap: () => MAX_WINDOWS, first });
  const startedAt = new Map<string, number>();
  let waitingForArea: model.Saved | null = null;
  const deliveries = new Map<string, Delivery[]>();
  const clear = (): Rect => ({ ...area(), w: Math.max(0, area().w - avoid()) });

  const apply = (next: model.Windows) => {
    windows = next;
    changed();
  };

  const settled = (slug: string): boolean => {
    const store = chatStores.store(slug);

    return store === null || store.chat !== null || Date.now() - (startedAt.get(slug) ?? 0) > STORE_WAIT_MS;
  };

  const aliveIds = (known: Set<string>): Set<string> => {
    const alive = new Set(known);
    for (const one of windows.list) {
      if (one.chat === null || alive.has(one.chat)) {
        continue;
      }
      const store = chatStores.store(one.slug);
      const gone = store !== null && store.shown && store.chat === null;
      if (!gone) {
        alive.add(one.chat);
      }
    }

    return alive;
  };

  function sync(defs: AgentDef[]) {
    const knownDefs = new Set(defs.map((def) => def.slug));
    const forgotten = defs.length > 0 && windows.list.some((one) => !knownDefs.has(one.slug));
    if (forgotten) {
      apply(model.forget(windows, defs.map((def) => def.slug)));
    }
    const known = listed() ? new Set(chats().map((one) => one.id)) : null;
    const pruned = known ? model.withoutGone(windows, aliveIds(known)) : windows;
    if (pruned !== windows) {
      const kept = new Set(pruned.list.map((one) => one.slug));
      windows.list.filter((one) => !kept.has(one.slug)).forEach((one) => leave(one.slug));
      apply(pruned);
    }
    const synced = windows.list.reduce((next, one) => {
      const chat = chatStores.store(one.slug)?.chat;

      return chat && one.chat !== chat ? model.withChat(next, one.slug, chat) : next;
    }, windows);
    if (synced !== windows) {
      apply(synced);
    }

    model.releasable(windows, chatStores.slugs, LIVE_CAP).forEach(leave);
    flush();

    if (!listed()) {
      return;
    }
    const wanted = windows.list.filter((one) => WINDOW_STATES[one.state].frame !== Frame.Hidden || chatStores.store(one.slug) !== null);
    const pending = wanted.filter((one) => chatStores.store(one.slug) === null);
    if (pending.length === 0 || !wanted.every((one) => settled(one.slug))) {
      return;
    }
    const next = pending[0];
    const def = defs.find((each) => each.slug === next.slug);
    if (def) {
      startedAt.set(def.slug, Date.now());
      chatStores.show(def, next.chat ?? undefined);
    }
  }

  function flush() {
    [...deliveries].forEach(([slug, waiting]) => {
      const store = chatStores.store(slug);
      if (store === null || store.chat === null) {
        return;
      }
      deliveries.delete(slug);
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

  function leave(slug: string) {
    chatStores.store(slug) && chatStores.close(slug);
    startedAt.delete(slug);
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
      return windows.list.filter((one) => WINDOW_STATES[one.state].frame !== Frame.Hidden).map((one) => one.slug);
    },
    get visibleChats() {
      return windows.list.filter((one) => WINDOW_STATES[one.state].frame !== Frame.Hidden).flatMap((one) => chatStores.store(one.slug)?.chat ?? []);
    },
    get expanded() {
      return model.expandedSlug(windows);
    },
    get front() {
      return model.frontSlug(windows);
    },
    get marks() {
      return model.marks(windows);
    },
    get waiting() {
      return windows.list.filter((one) => needsYou(chatStores.store(one.slug))).map((one) => one.slug);
    },
    get minimised() {
      return windows.list.filter((one) => WINDOW_STATES[one.state].rail === RailMark.Minimised).map((one) => one.slug);
    },
    get progress() {
      return [windows.list.map((one) => `${one.slug}:${one.state}`), chatStores.slugs, windows.list.map((one) => chatStores.store(one.slug)?.chat ?? null), windows.list.map((one) => chatStores.store(one.slug)?.shown ?? null)];
    },
    store: (slug: string) => (chatStores.slugs.includes(slug) ? chatStores.store(slug) : null),
    frame: (one: model.ChatWindow) => model.frameOf(one, area()),
    stack: (slug: string) => model.stackOf(windows, slug),
    sync,
    open: (def: AgentDef) => apply(model.open(windows, def.slug, clear())),
    deliver: (def: AgentDef, deliver: Delivery) => {
      apply(model.open(windows, def.slug, clear()));
      deliveries.set(def.slug, [...(deliveries.get(def.slug) ?? []), deliver]);
      flush();
    },
    openChat: (def: AgentDef, chat: string) => {
      if (openChats.bring(chat, chatStores.store(def.slug)?.chat ?? null)) {
        return;
      }
      apply(model.open(windows, def.slug, clear()));
      chatStores.show(def, chat);
    },
    get preview() {
      return model.previewing(windows);
    },
    showPreview: (on: boolean) => apply(model.withPreview(windows, on)),
    fresh: (def: AgentDef) => {
      apply(model.open(windows, def.slug, clear()));
      chatStores.fresh(def);
    },
    focus: (slug: string) => apply(model.focus(windows, slug)),
    minimise: (slug: string) => apply(model.minimise(windows, slug)),
    restore: (slug: string) => apply(model.restore(windows, slug)),
    expand: (slug: string) => apply(model.expand(windows, slug)),
    collapse: (slug: string) => apply(model.collapse(windows, slug)),
    close: (slug: string) => (leave(slug), apply(model.close(windows, slug))),
    move: (slug: string, dx: number, dy: number) => apply(model.move(windows, slug, dx, dy, area())),
    resize: (slug: string, edge: Edge, dx: number, dy: number) => apply(model.resize(windows, slug, edge, dx, dy, area())),
    width: (slug: string, px: number) => apply(model.resized(windows, slug, px, clear())),
    dock: (slug: string, side: Side.Left | Side.Right) => apply(model.dock(windows, slug, side, clear())),
    float: (slug: string, at: { x: number; y: number }) => apply(model.float(windows, slug, at, area())),
    fit,
    saved: () => waitingForArea ?? model.savedOf(windows),
    restoreFrom: (saved: model.Saved | undefined) => {
      waitingForArea = saved ?? null;
      windows = model.EMPTY;
      fit();
    }
  };
}
