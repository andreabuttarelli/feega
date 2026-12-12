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
import { roster } from './roster.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  roster.defs = [];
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

const rows = () => [...document.querySelectorAll('[data-testid="agent-row"]')] as HTMLElement[];

describe('the Agents screen', () => {
  it('lists the named agents with an avatar and the provider badge', () => {
    roster.defs = DEFAULT_AGENTS;
    screen();

    expect(rows().map((row) => row.dataset.slug)).toEqual(DEFAULT_AGENTS.map((agent) => agent.slug));
    expect(rows()[0].querySelector('[data-testid="pixel-avatar"]')).not.toBeNull();
    expect(rows()[0].querySelector('[data-testid="provider-badge"]')).not.toBeNull();
  });

  it('asks the host for the agents when it opens', () => {
    const { tohost } = screen();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AgentDefsList });
  });

  it('starts a chat with the role when an agent has none yet', () => {
    roster.defs = DEFAULT_AGENTS;
    const { tohost } = screen();

    (rows()[0].querySelector('.main') as HTMLElement).click();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiStart, agent: 'claude', slug: 'ux-reviewer' });
  });

  it('opens the latest chat of an agent and keeps the older ones folded', () => {
    roster.defs = DEFAULT_AGENTS;
    ai.chats = [chat('old', 'Old', 'copy-editor', Date.now() - 7_200_000), chat('new', 'Shorten hero', 'copy-editor', Date.now() - 60_000, true)];
    const { tohost } = screen();
    const row = rows().find((each) => each.dataset.slug === 'copy-editor')!;

    expect(row.textContent).toContain('Shorten hero');
    expect(q('thread-running')).not.toBeNull();
    expect(q('agent-older')).toBeNull();
    (row.querySelector('.main') as HTMLElement).click();
    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiOpen, chat: 'new' });

    q('agent-fold')!.click();
    flushSync();
    expect(document.querySelectorAll('[data-testid="agent-old-chat"]')).toHaveLength(1);
  });

  it('creates a new agent from the plus button', () => {
    roster.defs = DEFAULT_AGENTS;
    const { tohost } = screen();

    q('agent-new')!.click();

    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AgentDefSave, agent: expect.objectContaining({ name: 'New agent', slug: 'new-agent' }) }));
  });

  it('shows the instructions of the open agent and saves an edit', () => {
    roster.defs = DEFAULT_AGENTS;
    ai.chats = [chat('c', 'x', 'copy-editor')];
    ai.chat = 'c';
    const { tohost } = screen();
    const box = q('def-instructions') as HTMLTextAreaElement;

    expect(box.value).toBe(DEFAULT_AGENTS[2].instructions);
    box.value = 'Be blunt.';
    box.dispatchEvent(new Event('change', { bubbles: true }));

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AgentDefSave, agent: { ...DEFAULT_AGENTS[2], instructions: 'Be blunt.' } });
  });

  it('puts a quick action in the chat box', () => {
    roster.defs = DEFAULT_AGENTS;
    ai.chats = [chat('c', 'x', 'copy-editor')];
    ai.chat = 'c';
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

  it('keeps chats without an agent, and test runs, in their own group', () => {
    ai.chats = [chat('loose', 'Free chat', null)];
    dock.restore([{ at: Date.now() - 3_600_000, names: ['Ana'], yes: 1, total: 1, report: '' }]);
    screen();

    expect(document.querySelectorAll('[data-testid="thread-row"]')).toHaveLength(2);
  });

  it('shows the summary of a test run when its row is picked', () => {
    dock.restore([{ at: Date.now() - 60_000, names: ['Ana', 'Bo'], yes: 1, total: 2, report: '' }]);
    screen();

    q('thread-row')!.click();
    flushSync();

    expect(q('context-run')?.textContent).toBe('1 of 2 would buy');
  });
});
