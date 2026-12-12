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

describe('the Agents screen', () => {
  it('lists chats and test runs as threads with an avatar each', () => {
    ai.chats = [{ id: 'c1', agent: 'claude' as never, title: 'Make cards same height', updatedAt: Date.now(), running: true }];
    dock.restore([{ at: Date.now() - 3_600_000, names: ['Ana'], yes: 1, total: 1, report: '' }]);
    screen();

    const rows = document.querySelectorAll('[data-testid="thread-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('[data-testid="pixel-avatar"]')).not.toBeNull();
    expect(rows[0].textContent).toContain('Make cards same height');
    expect(q('thread-running')).not.toBeNull();
  });

  it('opens a chat in the host when its row is clicked', () => {
    ai.chats = [{ id: 'c1', agent: 'claude' as never, title: 'A', updatedAt: Date.now(), running: false }];
    const { tohost } = screen();

    q('thread-row')!.click();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiOpen, chat: 'c1' });
  });

  it('filters the list from the search field', () => {
    ai.chats = [
      { id: 'c1', agent: 'claude' as never, title: 'Cards', updatedAt: Date.now(), running: false },
      { id: 'c2', agent: 'claude' as never, title: 'Footer', updatedAt: Date.now(), running: false }
    ];
    screen();
    const input = q('thread-search') as HTMLInputElement;

    input.value = 'foot';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect(document.querySelectorAll('[data-testid="thread-row"]')).toHaveLength(1);
  });

  it('shows the selection in the context column with a Go to element action', () => {
    const { onreveal } = screen('source: src/routes/+page.svelte:26:3\nselector: h1');

    expect(q('context-element')).not.toBeNull();
    q('context-go')!.click();

    expect(onreveal).toHaveBeenCalled();
  });

  it('asks for a selection when there is none, and still offers the connect empty state', () => {
    screen();

    expect(q('context-none')).not.toBeNull();
    expect(q('ai-no-agent')).not.toBeNull();
  });

  it('shows the summary of a test run when its row is picked', () => {
    dock.restore([{ at: Date.now() - 60_000, names: ['Ana', 'Bo'], yes: 1, total: 2, report: '' }]);
    screen();

    q('thread-row')!.click();
    flushSync();

    expect(q('context-run')?.textContent).toBe('1 of 2 would buy');
  });
});
