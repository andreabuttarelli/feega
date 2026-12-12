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
  const onsave = vi.fn();
  const onremove = vi.fn();
  mounted = mount(AgentOverlay, { target: document.body, props: { def: DEFAULT_AGENTS[1], pinned, settings: false, onsave, onremove, onpin, onclose, context: null, tohost: vi.fn(), capture: async () => null, onconnect: vi.fn() } });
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

  it('has one header, with the provider picker inside it', () => {
    overlay();

    expect(document.querySelectorAll('header')).toHaveLength(1);
    expect(document.querySelectorAll('[data-testid="ai-agent"]')).toHaveLength(1);
    expect(q('overlay-provider')).not.toBeNull();
  });

  it('closes on Escape, and from the close button', () => {
    const { onclose } = overlay();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    q('overlay-close')!.click();

    expect(onclose).toHaveBeenCalledTimes(2);
  });

  it('closes when the scrim is clicked, and has none while pinned', () => {
    const { onclose } = overlay();

    q('overlay-scrim')!.click();

    expect(onclose).toHaveBeenCalled();
    unmount(mounted!);
    mounted = null;
    overlay(true);
    expect(q('overlay-scrim')).toBeNull();
  });

  it('stays open on Escape while pinned', () => {
    const { onclose } = overlay(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(onclose).not.toHaveBeenCalled();
  });

  it('swaps the chat for the agent settings from the gear', () => {
    overlay();

    q('overlay-settings')!.click();
    flushSync();

    expect(q('agent-settings')).not.toBeNull();
    expect(q('ai-thread')).toBeNull();
    expect(q('def-name') as HTMLInputElement | null).toHaveProperty('value', 'UI Polisher');
  });

  it('toggles the pin', () => {
    const { onpin } = overlay();

    q('overlay-pin')!.click();

    expect(onpin).toHaveBeenCalled();
  });
});
