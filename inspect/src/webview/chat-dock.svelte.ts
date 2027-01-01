import { ToHost, type ChatRow, type HostMessage } from '../messages';
import type { AgentDef } from '../agents/agent-def';
import { openAgent } from './agent-open';
import { chatState, claim, forget, type ChatState } from './ai-state.svelte';
import { MAX_COLUMNS, closeColumn, openColumn } from './chat-columns';

export type DockDeps = { tohost: (message: HostMessage) => void; chats: () => ChatRow[]; cap?: () => number; changed?: () => void };

export function chatDock({ tohost, chats, cap = () => MAX_COLUMNS, changed = () => undefined }: DockDeps) {
  let slugs = $state<string[]>([]);
  let focus = $state<string | null>(null);
  const stores = new Map<string, ChatState>();

  const claimed = (store: ChatState) => (message: HostMessage) => tohost({ ...message, request: claim(store) } as HostMessage);

  function release(slug: string) {
    const store = stores.get(slug);
    if (!store) {
      return;
    }
    const shared = [...stores.values()].some((other) => other !== store && other.chat === store.chat);
    if (store.chat && !shared) {
      tohost({ kind: ToHost.AiRelease, chat: store.chat });
    }
    forget(store);
    stores.delete(slug);
  }

  function hold(id: string): ChatState {
    const next = openColumn(slugs, id, cap());
    slugs.filter((slug) => !next.slugs.includes(slug)).forEach(release);
    const store = stores.get(id) ?? chatState();
    stores.set(id, store);
    slugs = next.slugs;
    focus = next.focus;

    return store;
  }

  function show(id: string, def: AgentDef, chat?: string) {
    const known = stores.has(id);
    const store = hold(id);
    if (chat && store.chat !== chat) {
      store.agent ??= def.provider;
      claimed(store)({ kind: ToHost.AiOpen, chat });
    } else if (!known) {
      openAgent(def, chats(), claimed(store), store);
    }
    changed();
  }

  function close(slug: string) {
    release(slug);
    slugs = closeColumn(slugs, slug);
    focus = slugs.includes(focus ?? '') ? focus : (slugs.at(-1) ?? null);
    changed();
  }

  function fresh(id: string, def: AgentDef, agent: string = def.provider) {
    const store = hold(id);
    store.agent = agent;
    claimed(store)({ kind: ToHost.AiStart, agent: agent as never, slug: def.slug });
    changed();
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
