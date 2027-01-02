import { ToHost, type ChatRow, type HostMessage } from '../messages';
import type { AgentDef } from '../agents/agent-def';
import { openAgent, startAgent } from './agent-open';
import { ai, chatState, claim, forget, isHeld, unclaim, type ChatState } from './ai-state.svelte';
import { startingAgent } from './ai-view';
import { MAX_COLUMNS, closeColumn, openColumn } from './chat-columns';
import { joinGroup } from './chat-rail.svelte';

export type DockDeps = { tohost: (message: HostMessage) => void; chats: () => ChatRow[]; listed: () => boolean; cap?: () => number; changed?: () => void; first?: { slug: string; store: ChatState } };

export function chatDock({ tohost, chats, listed, cap = () => MAX_COLUMNS, changed = () => undefined, first }: DockDeps) {
  let slugs = $state<string[]>([]);
  let focus = $state<string | null>(null);
  const stores = new Map<string, ChatState>();
  let unused = first ?? null;

  const claimed = (store: ChatState) => (message: HostMessage) => tohost({ ...message, request: claim(store) } as HostMessage);

  function storeFor(slug: string): ChatState {
    const ready = unused?.slug === slug ? unused.store : null;
    ready && (unused = null);

    return ready ?? chatState();
  }

  function release(slug: string) {
    const store = stores.get(slug);
    if (!store) {
      return;
    }
    if (store.chat) {
      tohost({ kind: ToHost.AiRelease, chat: store.chat });
    }
    forget(store);
    stores.delete(slug);
  }

  function bring(def: AgentDef, store: ChatState, chat: string | null) {
    if (chat) {
      joinGroup(chat, store.chat);
      claimed(store)({ kind: ToHost.AiOpen, chat });
      return;
    }
    if (isHeld(store)) {
      store.agent ??= startingAgent(def.provider, ai.agents);
      return;
    }

    unclaim(store);
    openAgent(def, chats(), claimed(store), store);
  }

  function show(def: AgentDef, chat?: string) {
    if (!chat && !stores.has(def.slug) && !listed()) {
      return;
    }
    const next = openColumn(slugs, def.slug, cap());
    slugs.filter((slug) => !next.slugs.includes(slug)).forEach(release);
    if (!stores.has(def.slug)) {
      const store = storeFor(def.slug);
      const wanted = chat ?? store.chat;
      stores.set(def.slug, store);
      bring(def, store, wanted);
    } else if (chat && stores.get(def.slug)!.chat !== chat) {
      claimed(stores.get(def.slug)!)({ kind: ToHost.AiOpen, chat });
    }
    slugs = next.slugs;
    focus = next.focus;
    changed();
  }

  function close(slug: string) {
    release(slug);
    slugs = closeColumn(slugs, slug);
    focus = slugs.includes(focus ?? '') ? focus : (slugs.at(-1) ?? null);
    changed();
  }

  function fresh(def: AgentDef) {
    show(def);
    const store = stores.get(def.slug);
    if (store) {
      startAgent(def, claimed(store), store, { newChat: true });
    }
  }

  function trim() {
    if (slugs.length <= cap()) {
      return;
    }
    slugs.slice(0, Math.max(0, slugs.length - cap())).forEach(release);
    slugs = slugs.slice(-cap());
    focus = slugs.includes(focus ?? '') ? focus : (slugs.at(-1) ?? null);
    changed();
  }

  function clear() {
    [...slugs].forEach(release);
    slugs = [];
    focus = null;
    changed();
  }

  return {
    get slugs() {
      return slugs;
    },
    get focus() {
      return focus;
    },
    store: (slug: string) => stores.get(slug) ?? null,
    show,
    trim,
    close,
    fresh,
    clear
  };
}
