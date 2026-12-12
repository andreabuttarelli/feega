vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import AgentOverlay from './AgentOverlay.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const overlay = (pinned = false) => {
  const onclose = vi.fn();
  const onpin = vi.fn();
  mounted = mount(AgentOverlay, { target: document.body, props: { def: DEFAULT_AGENTS[1], pinned, onpin, onclose, context: null, tohost: vi.fn(), capture: async () => null, onconnect: vi.fn() } });
  flushSync();

  return { onclose, onpin };
};

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('the agent overlay', () => {
  it('shows the agent name and its chat', () => {
    overlay();

    expect(q('overlay-name')?.textContent).toBe('UI Polisher');
    expect(q('ai-panel')).not.toBeNull();
  });

  it('closes on Escape, and from the close button', () => {
    const { onclose } = overlay();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    q('overlay-close')!.click();

    expect(onclose).toHaveBeenCalledTimes(2);
  });

  it('stays open on Escape while pinned', () => {
    const { onclose } = overlay(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(onclose).not.toHaveBeenCalled();
  });

  it('toggles the pin', () => {
    const { onpin } = overlay();

    q('overlay-pin')!.click();

    expect(onpin).toHaveBeenCalled();
  });
});
