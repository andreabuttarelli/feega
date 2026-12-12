vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost } from '../messages';
import AgentsScreen from './AgentsScreen.svelte';
import { ai } from './ai-state.svelte';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { dock } from './swarm-dock.svelte';
import { focus } from './agent-focus.svelte';
import { roster } from './roster.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  roster.defs = [];
  focus.slug = null;
  ai.chats = [];
  ai.chat = null;
  ai.agent = null;
  ai.agents = [];
  ai.state = AiState.Idle;
  dock.restore([]);
});

const screen = (context: string | null = null) => {
  const tohost = vi.fn();
  const onreveal = vi.fn();
  mounted = mount(AgentsScreen, { target: document.body, props: { context, tohost, capture: async () => null, onconnect: vi.fn(), onreveal } });
  flushSync();

  return { tohost, onreveal };
};

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

const chat = (id: string, title: string, slug: string | null, updatedAt = Date.now(), running = false) => ({ id, agent: 'claude' as never, slug, title, updatedAt, running });

const history = () => [...document.querySelectorAll('[data-testid="thread-row"]')] as HTMLElement[];

describe('the Agents screen', () => {
  it('lists only the chats of the selected agent as history', () => {
    roster.defs = DEFAULT_AGENTS;
    focus.slug = 'copy-editor';
    ai.chats = [chat('a', 'Shorten hero', 'copy-editor'), chat('b', 'Fix cards', 'ux-reviewer'), chat('c', 'Free chat', null)];
    screen();

    expect(history().map((row) => row.textContent)).toEqual([expect.stringContaining('Shorten hero')]);
    expect(q('history-title')?.textContent).toBe('Copy Editor');
    expect(q('agent-row')).toBeNull();
  });

  it('opens a chat from the history', () => {
    roster.defs = DEFAULT_AGENTS;
    focus.slug = 'copy-editor';
    ai.chats = [chat('a', 'Shorten hero', 'copy-editor')];
    const { tohost } = screen();

    history()[0].click();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiOpen, chat: 'a' });
  });

  it('starts a new chat with the selected agent from the plus button', () => {
    roster.defs = DEFAULT_AGENTS;
    focus.slug = 'copy-editor';
    const { tohost } = screen();

    q('thread-new')!.click();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiStart, agent: 'claude', slug: 'copy-editor' });
  });

  it('filters the history from the search field', () => {
    roster.defs = DEFAULT_AGENTS;
    focus.slug = 'copy-editor';
    ai.chats = [chat('a', 'Shorten hero', 'copy-editor'), chat('b', 'Footer links', 'copy-editor')];
    screen();
    const input = q('thread-search') as HTMLInputElement;

    input.value = 'foot';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect(history()).toHaveLength(1);
  });

  it('keeps chats without an agent, and test runs, under All chats', () => {
    roster.defs = DEFAULT_AGENTS;
    focus.slug = 'copy-editor';
    ai.chats = [chat('loose', 'Free chat', null), chat('a', 'Shorten hero', 'copy-editor')];
    dock.restore([{ at: Date.now() - 3_600_000, names: ['Ana'], yes: 1, total: 1, report: '' }]);
    screen();

    q('all-chats')!.click();
    flushSync();

    expect(history().map((row) => row.dataset.kind)).toEqual(['chat', 'test']);
  });

  it('shows the instructions of the selected agent and saves an edit', () => {
    roster.defs = DEFAULT_AGENTS;
    focus.slug = 'copy-editor';
    const { tohost } = screen();
    const box = q('def-instructions') as HTMLTextAreaElement;

    expect(box.value).toBe(DEFAULT_AGENTS[2].instructions);
    box.value = 'Be blunt.';
    box.dispatchEvent(new Event('change', { bubbles: true }));

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AgentDefSave, agent: { ...DEFAULT_AGENTS[2], instructions: 'Be blunt.' } });
  });

  it('puts a quick action in the chat box', () => {
    roster.defs = DEFAULT_AGENTS;
    focus.slug = 'copy-editor';
    screen();

    q('quick-action')!.click();

    expect(ai.draft).toContain('Review this page');
    ai.draft = null;
  });

  it('shows the selection in the context column with a Go to element action', () => {
    const { onreveal } = screen('source: src/routes/+page.svelte:26:3\nselector: h1');

    expect(q('context-element')).not.toBeNull();
    q('context-go')!.click();

    expect(onreveal).toHaveBeenCalled();
  });

  it('still offers the connect empty state when no agent is installed', () => {
    screen();

    expect(q('ai-no-agent')).not.toBeNull();
  });

  it('shows the summary of a test run when its row is picked under All chats', () => {
    dock.restore([{ at: Date.now() - 60_000, names: ['Ana', 'Bo'], yes: 1, total: 2, report: '' }]);
    screen();

    q('all-chats')!.click();
    flushSync();
    history()[0].click();
    flushSync();

    expect(q('context-run')?.textContent).toBe('1 of 2 would buy');
  });
});
