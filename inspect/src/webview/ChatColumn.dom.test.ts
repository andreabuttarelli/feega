import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ChatColumn from './ChatColumn.svelte';
import { Face, showFace } from './chat-registry.svelte';
import { AiState, ToHost, ToView, type HostMessage } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import { ai, aiHeard, chatState } from './ai-state.svelte';
import { chatPanels } from './chat-panels-state.svelte';
import { EMPTY_PANELS } from './chat-panels';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  showFace(Face.Chat);
  chatPanels.set(EMPTY_PANELS);
  chatPanels.held.clear();
  Object.assign(ai, { chats: [], listed: false, agents: [] });
  document.body.innerHTML = '';
});

const row = (id: string) => ({ id, agent: 'claude', slug: 'feego', parent: null, title: `chat ${id}`, updatedAt: 1, createdAt: 1 });

type Start = Extract<HostMessage, { kind: ToHost.AiStart }>;
type Open = Extract<HostMessage, { kind: ToHost.AiOpen }>;
const isNewChat = (message: HostMessage): message is Start => message.kind === ToHost.AiStart && message.newChat === true;
const isOpenOf = (chat: string) => (message: HostMessage): message is Open => message.kind === ToHost.AiOpen && message.chat === chat;

function openColumn(store: ReturnType<typeof chatState>, tohost: (message: HostMessage) => void) {
  const shared = { context: null, focusTick: 0, tohost, onsee: () => undefined, capture: async () => null };
  mounted = mount(ChatColumn, { target: document.body, props: { def: { name: 'Feego', slug: 'feego', role: 'lead', provider: 'claude' } as never, store, project: 'site', folders: [], panels: true, defs: [{ name: 'Feego', slug: 'feego', role: 'lead', provider: 'claude' } as never], ...shared } });
  flushSync();
}

function tap(selector: string) {
  const button = document.querySelector<HTMLButtonElement>(selector)!;
  button.click();
  flushSync();
}

function openNewChat() {
  tap('[data-testid="all-chats-open"]');
  tap('[data-testid="all-chats-new"]');
}

describe('a new chat beside the open one', () => {
  it('opens the new chat in a panel and leaves the main chat alone', async () => {
    Object.assign(ai, { agents: [{ id: 'claude', label: 'Claude Code', installed: true, adapter: false, install: '' }], agentsHeard: true, chats: [row('c1')], listed: true });
    const store = chatState();
    Object.assign(store, { chat: 'c1', agent: 'claude', state: AiState.Ready, items: [{ kind: ItemKind.User, text: 'hello', context: null }] });
    const sent: HostMessage[] = [];

    openColumn(store, (message) => sent.push(message));
    openNewChat();

    const start = sent.find(isNewChat);
    expect(start).toBeDefined();
    aiHeard({ kind: ToView.AiChat, chat: 'c2', request: start!.request, agent: 'claude', state: AiState.Ready, items: [], modes: [], mode: null, configs: [] } as never);
    aiHeard({ kind: ToView.AiChats, chats: [row('c1'), row('c2')], active: 'c1' } as never);
    flushSync();

    const opened = sent.find(isOpenOf('c2'));
    expect(opened).toBeDefined();
    aiHeard({ kind: ToView.AiChat, chat: 'c2', request: opened!.request, agent: 'claude', state: AiState.Ready, items: [], modes: [], mode: null, configs: [] } as never);
    flushSync();
    await tick();
    await tick();
    expect(store.chat).toBe('c1');
    expect(store.items).toHaveLength(1);
    expect(document.querySelector('[data-testid="chat-panel"][data-chat="c2"]')).not.toBeNull();
    expect(document.activeElement).toBe(document.querySelector('[data-testid="chat-panel"] [data-testid="ai-input"]'));
  });

  it('keeps a main chat with no items in the main store', () => {
    Object.assign(ai, { agents: [{ id: 'claude', label: 'Claude Code', installed: true, adapter: false, install: '' }], agentsHeard: true, chats: [row('c1')], listed: true });
    const store = chatState();
    Object.assign(store, { chat: 'c1', agent: 'claude', state: AiState.Ready, items: [] });
    const sent: HostMessage[] = [];

    openColumn(store, (message) => sent.push(message));
    openNewChat();

    const start = sent.find(isNewChat);
    expect(start).toBeDefined();
    aiHeard({ kind: ToView.AiChat, chat: 'c2', request: start!.request, agent: 'claude', state: AiState.Ready, items: [], modes: [], mode: null, configs: [] } as never);
    aiHeard({ kind: ToView.AiChats, chats: [row('c1'), row('c2')], active: 'c1' } as never);
    flushSync();

    expect(store.chat).toBe('c2');
    expect(document.querySelector('[data-testid="chat-panel"]')).toBeNull();
  });

  it('starts the new chat on the agent the main chat uses now', () => {
    Object.assign(ai, { agents: [{ id: 'claude', label: 'Claude Code', installed: true, adapter: false, install: '' }, { id: 'codex', label: 'Codex', installed: true, adapter: false, install: '' }], agentsHeard: true, chats: [row('c1')], listed: true });
    const store = chatState();
    Object.assign(store, { chat: 'c1', agent: 'codex', state: AiState.Ready, items: [{ kind: ItemKind.User, text: 'hello', context: null }] });
    const sent: HostMessage[] = [];

    openColumn(store, (message) => sent.push(message));
    openNewChat();

    const start = sent.find(isNewChat);
    expect(start).toBeDefined();
    expect(start!.agent).toBe('codex');
  });
});

describe('the chat column with controls in a sheet', () => {
  it('gives another face the column, not a click-through layer over the chat', () => {
    showFace(Face.Swipes);
    const shared = { context: null, focusTick: 0, tohost: () => undefined, onsee: () => undefined, capture: async () => null };
    mounted = mount(ChatColumn, { target: document.body, props: { def: { name: 'Feego', slug: 'feego', role: 'lead' } as never, store: null, project: 'site', folders: [], sheet: true, ...shared } });
    flushSync();

    expect((document.querySelector('.pane') as HTMLElement).hidden).toBe(true);
  });

  it('keeps the chat in full view while an element is edited by hand', () => {
    showFace(Face.Controls);
    const shared = { context: null, focusTick: 0, tohost: () => undefined, onsee: () => undefined, capture: async () => null };
    mounted = mount(ChatColumn, { target: document.body, props: { def: { name: 'Feego', slug: 'feego', role: 'lead' } as never, store: null, project: 'site', folders: [], sheet: true, ...shared } });
    flushSync();

    expect((document.querySelector('.pane') as HTMLElement).hidden).toBe(false);
    expect(document.querySelector('[data-testid=face-controls]')).toBeNull();
  });
});
