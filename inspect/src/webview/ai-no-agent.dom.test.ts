vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState } from '../messages';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.agent = null;
  ai.agents = [];
  ai.state = AiState.Idle;
});

const panel = (onconnect = vi.fn()) => {
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost: vi.fn(), capture: async () => null, onconnect } });
  flushSync();

  return onconnect;
};

describe('Agents mode without an agent', () => {
  it('explains what to do instead of only saying Choose an agent', () => {
    panel();

    expect(document.querySelector('[data-testid="ai-no-agent"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="ai-empty"]')).toBeNull();
  });

  it('offers to install or connect an agent when none is on the machine', () => {
    const onconnect = panel();

    (document.querySelector('[data-testid="ai-install-agent"]') as HTMLButtonElement).click();

    expect(onconnect).toHaveBeenCalledOnce();
  });
});
