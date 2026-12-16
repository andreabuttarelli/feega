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
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the first agent opened from the rail', () => {
  it('keeps the chat the host is opening instead of starting an empty one', () => {
    const tohost = vi.fn();
    ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
    ai.agent = null;
    ai.state = AiState.Idle;
    ai.items = [];
    ai.listed = true;
    ai.chats = [{ id: 'chat-1', agent: 'claude', slug: 'growth', title: 'Growth', updatedAt: 1, running: false }];
    mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null, slug: 'growth' } });
    flushSync();

    expect(tohost.mock.calls.map(([message]) => message.kind)).not.toContain(ToHost.AiStart);
  });
});
