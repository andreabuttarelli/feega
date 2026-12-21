vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToView } from '../messages';
import { AgentEventKind } from '../host/ai/agent-session';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { ConfigCategory } from '../host/ai/agent-session';
import { aiHeard, chatState, claim, forget } from './ai-state.svelte';
import ChatDock from './ChatDock.svelte';
import { chatDock } from './chat-dock.svelte';
import { ToHost, type HostMessage } from '../messages';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const snapshot = (chat: string, request?: string) => ({ kind: ToView.AiChat, chat, request, agent: 'opencode', state: AiState.Ready, items: [], modes: [], mode: null, configs: [] }) as never;
const said = (chat: string, text: string) => ({ kind: ToView.AiEvent, chat, event: { kind: AgentEventKind.Text, text } }) as never;

const q = (id: string, root: ParentNode = document) => root.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

const mountDock = (columns: { slug: string; def: (typeof DEFAULT_AGENTS)[number]; store: ReturnType<typeof chatState> }[]) => {
  mounted = mount(ChatDock, { target: document.body, props: { columns, focus: columns[0]?.slug ?? null, width: 400, onwidth: vi.fn(), onunpin: vi.fn(), onclose: vi.fn(), onsave: vi.fn(), onremove: vi.fn(), onconnect: vi.fn(), context: null, tohost: vi.fn(), capture: async () => null } });
  flushSync();
};

describe('the chat dock', () => {
  it('puts each pinned chat in its own in-flow column, with no scrim', () => {
    const [first, second] = [chatState(), chatState()];
    mountDock([{ slug: DEFAULT_AGENTS[0].slug, def: DEFAULT_AGENTS[0], store: first }, { slug: DEFAULT_AGENTS[1].slug, def: DEFAULT_AGENTS[1], store: second }]);

    expect(document.querySelectorAll('[data-testid="agent-overlay"]')).toHaveLength(2);
    expect(q('overlay-scrim')).toBeNull();
    expect(q('chat-dock')!.children).toHaveLength(2);
  });

  it('streams two chats into their own columns without crosstalk', () => {
    const [first, second] = [chatState(), chatState()];
    aiHeard(snapshot('chat-1', claim(first)));
    aiHeard(snapshot('chat-2', claim(second)));
    mountDock([{ slug: DEFAULT_AGENTS[0].slug, def: DEFAULT_AGENTS[0], store: first }, { slug: DEFAULT_AGENTS[1].slug, def: DEFAULT_AGENTS[1], store: second }]);

    aiHeard(said('chat-1', 'alpha reply'));
    aiHeard(said('chat-2', 'beta reply'));
    flushSync();
    const [left, right] = [...document.querySelectorAll('[data-testid="agent-overlay"]')] as HTMLElement[];

    expect(left.textContent).toContain('alpha reply');
    expect(left.textContent).not.toContain('beta reply');
    expect(right.textContent).toContain('beta reply');
    expect(right.textContent).not.toContain('alpha reply');
    forget(first);
    forget(second);
  });

  it('shows each chat the model and effort of its own provider, and none when the provider has no choice', () => {
    const [first, second, third] = [chatState(), chatState(), chatState()];
    const pick = (id: string, name: string) => ({ id, name, category: ConfigCategory.Model, current: id, values: [{ id, name }] });
    first.configs = [pick('gemini-pro', 'Gemini Pro')];
    second.configs = [pick('qwen-coder', 'Qwen Coder'), { id: 'effort', name: 'Effort', category: ConfigCategory.Effort, current: 'high', values: [{ id: 'high', name: 'High' }] }];
    mountDock([DEFAULT_AGENTS[0], DEFAULT_AGENTS[1], DEFAULT_AGENTS[2]].map((def, at) => ({ slug: def.slug, def, store: [first, second, third][at] })));

    const chips = [...document.querySelectorAll('[data-testid="agent-overlay"]')].map((column) => column.querySelector('[data-testid="ai-model-chip"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null);

    expect(chips).toEqual(['Gemini Pro', 'Qwen CoderHigh', null]);
  });

  it('gives its space back when the last column closes', () => {
    mountDock([]);

    expect(q('chat-dock')!.children).toHaveLength(0);
  });
});

describe('the dock state', () => {
  const sent: HostMessage[] = [];
  let changes = 0;
  const dock = chatDock({ tohost: (message) => void sent.push(message), chats: () => [], changed: () => void changes++ });
  const [polisher, reviewer, third, fourth] = [DEFAULT_AGENTS[1], DEFAULT_AGENTS[0], { ...DEFAULT_AGENTS[0], slug: 'third' }, { ...DEFAULT_AGENTS[0], slug: 'fourth' }];

  it('opens a column per agent and focuses a re-click instead of duplicating it', () => {
    dock.show(polisher);
    dock.show(reviewer);
    const starts = sent.length;
    dock.show(polisher);

    expect(dock.slugs).toEqual([polisher.slug, reviewer.slug]);
    expect(dock.focus).toBe(polisher.slug);
    expect(sent).toHaveLength(starts);
  });

  it('caps the columns at three and releases the session of the one it drops', () => {
    const store = dock.store(polisher.slug)!;
    store.chat = 'chat-p';
    dock.show(third);
    dock.show(fourth);

    expect(dock.slugs).toHaveLength(3);
    expect(dock.slugs).not.toContain(polisher.slug);
    expect(sent).toContainEqual({ kind: ToHost.AiRelease, chat: 'chat-p' });
  });

  it('releases the session when a column closes, and when everything unpins', () => {
    dock.store(reviewer.slug)!.chat = 'chat-r';
    dock.close(reviewer.slug);
    expect(sent).toContainEqual({ kind: ToHost.AiRelease, chat: 'chat-r' });

    dock.clear();
    expect(dock.slugs).toEqual([]);
  });

  it('tells the app each time the set of columns changes, so it can be saved', () => {
    const before = changes;
    dock.show(polisher);
    dock.close(polisher.slug);

    expect(changes).toBe(before + 2);
  });
});
