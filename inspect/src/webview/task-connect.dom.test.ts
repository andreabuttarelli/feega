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
import { ItemKind, TaskOrigin } from '../host/ai/transcript';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

function card() {
  const tohost = vi.fn();
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  ai.agent = 'claude';
  ai.state = AiState.Ready;
  ai.items = [{ kind: ItemKind.User, text: 'Look at the analytics', context: null, origin: TaskOrigin.Feega, connect: [{ label: 'Google Analytics', toolkit: 'googleanalytics' }, { label: 'PostHog', toolkit: 'posthog' }] }];
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
  flushSync();

  return tohost;
}

describe('connect actions on a task from Feega', () => {
  it('shows one action per app', () => {
    card();

    expect([...document.querySelectorAll('[data-testid^="ai-connect-"]')].map((button) => button.textContent)).toEqual(['Google Analytics', 'PostHog']);
  });

  it('a click asks the host to connect that app', () => {
    const tohost = card();
    document.querySelector<HTMLElement>('[data-testid="ai-connect-posthog"]')!.click();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.ConnectApp, toolkit: 'posthog' });
  });
});
