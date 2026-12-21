vi.hoisted(() => {
  globalThis.PointerEvent = class extends MouseEvent {
    pointerType = 'mouse';
  } as never;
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
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
});

const overlay = (pinned = false, width?: number) => {
  const onwidth = vi.fn();
  const onclose = vi.fn();
  const onpin = vi.fn();
  const onsave = vi.fn();
  const onremove = vi.fn();
  mounted = mount(AgentOverlay, { target: document.body, props: { def: DEFAULT_AGENTS[1], pinned, settings: false, width, onwidth, onsave, onremove, onpin, onclose, context: null, tohost: vi.fn(), capture: async () => null, onconnect: vi.fn() } });
  flushSync();

  return { onclose, onpin, onsave, onwidth };
};

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

const openSettings = () => {
  q('ai-agent-chip')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' }));
  q('ai-agent-chip')!.click();
  flushSync();
  q('overlay-settings')!.click();
  flushSync();
};

describe('the agent overlay', () => {
  it('shows the agent name and its chat', () => {
    overlay();

    expect(q('overlay-name')?.textContent).toBe('Developer');
    expect(q('ai-panel')).not.toBeNull();
  });

  it('has one floating header, with the provider picker in the input box', () => {
    overlay();

    expect(document.querySelectorAll('header')).toHaveLength(1);
    expect(document.querySelectorAll('[data-testid="ai-agent"]')).toHaveLength(1);
    expect(document.querySelector('header [data-testid="ai-agent"]')).toBeNull();
    expect(q('ai-agent')!.closest('.send')).not.toBeNull();
    expect(q('overlay-provider')).toBeNull();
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

  it('opens the settings as a card beside the chat, which stays visible', () => {
    overlay();

    openSettings();

    expect(q('settings-card')).not.toBeNull();
    expect(q('settings-card')!.textContent).toContain('Settings · Developer');
    expect(q('ai-thread')).not.toBeNull();
    expect(q('def-name') as HTMLInputElement | null).toHaveProperty('value', 'Developer');
  });

  it('opens one card at a time, history after settings', () => {
    overlay();

    openSettings();
    q('ai-history')!.click();
    flushSync();

    expect(q('history-card')).not.toBeNull();
    expect(q('settings-card')).toBeNull();
    expect(q('ai-thread')).not.toBeNull();
  });

  it('closes only the card on Escape and on its close button, then the panel', () => {
    const { onclose } = overlay();

    openSettings();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flushSync();
    expect(q('settings-card')).toBeNull();
    expect(onclose).not.toHaveBeenCalled();

    q('ai-history')!.click();
    flushSync();
    q('side-card-close')!.click();
    flushSync();
    expect(q('history-card')).toBeNull();
    expect(onclose).not.toHaveBeenCalled();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onclose).toHaveBeenCalled();
  });

  it('toggles the settings card from the gear', () => {
    overlay();

    openSettings();
    openSettings();

    expect(q('settings-card')).toBeNull();
  });

  it('toggles the pin', () => {
    const { onpin } = overlay();

    q('overlay-pin')!.click();

    expect(onpin).toHaveBeenCalled();
  });
});

describe('the provider picker in the agent header', () => {
  const PROVIDERS = [{ id: 'claude', label: 'Claude Code', installed: true }, { id: 'opencode', label: 'OpenCode', installed: true }];

  it('opens a menu of the providers when the title block is clicked', async () => {
    Object.assign(ai, { agents: PROVIDERS, agent: 'opencode' });
    overlay();

    q('ai-agent')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' }));
    q('ai-agent')!.click();
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect([...document.querySelectorAll('[data-testid="ai-agent-option"]')].map((o) => o.getAttribute('data-agent'))).toEqual(['claude', 'opencode']);
  });

  it('saves the chosen provider on the agent', async () => {
    Object.assign(ai, { agents: PROVIDERS, agent: 'opencode' });
    const { onsave } = overlay();

    q('ai-agent')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' }));
    q('ai-agent')!.click();
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, 50));
    (document.querySelector('[data-agent="claude"]') as HTMLElement).click();

    expect(onsave).toHaveBeenCalledWith({ ...DEFAULT_AGENTS[1], provider: 'claude' });
  });

  it('is not a button, and has no chevron, when there is nothing to switch to', () => {
    Object.assign(ai, { agents: [PROVIDERS[0]], agent: 'claude' });
    overlay();

    expect(q('ai-agent')?.querySelector('svg.lucide-chevron-down')).toBeNull();
    expect(q('ai-agent')?.hasAttribute('data-switchable')).toBe(false);
  });
});

describe('the header icons and the pinned column', () => {
  const tipOf = async (id: string) => {
    (q(id)!.closest('.tip-anchor') as HTMLElement).dispatchEvent(new FocusEvent('focus'));
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, 400));

    return q('rail-tip')?.textContent ?? '';
  };

  it('labels every header icon with a tooltip', async () => {
    overlay();

    expect(await tipOf('ai-history')).toContain('History');
    document.body.querySelectorAll('[data-testid=rail-tip]').forEach((tip) => tip.remove());
    expect(await tipOf('overlay-pin')).toContain('Pin to side');
    document.body.querySelectorAll('[data-testid=rail-tip]').forEach((tip) => tip.remove());
    expect(await tipOf('overlay-close')).toContain('Close');
  });

  it('says Pin to side, then Unpin', () => {
    overlay();
    expect(q('overlay-pin')!.getAttribute('aria-label')).toBe('Pin to side');
    unmount(mounted!);
    mounted = null;
    overlay(true);

    expect(q('overlay-pin')!.getAttribute('aria-label')).toBe('Unpin');
  });

  it('opens at the default width until a saved width is passed', () => {
    overlay();

    expect(q('agent-overlay')!.style.getPropertyValue('--overlay-w')).toBe('640px');
  });

  it('does not drag wider than a narrow window', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 420 });
    const { onwidth } = overlay(false, 400);
    const edge = q('overlay-resize')!;
    edge.setPointerCapture = () => undefined;

    edge.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, bubbles: true }));
    edge.dispatchEvent(new PointerEvent('pointermove', { clientX: 5000, bubbles: true }));
    flushSync();

    const shown = parseFloat(q('agent-overlay')!.style.getPropertyValue('--overlay-w'));
    expect(shown).toBeLessThanOrEqual(420 - 48);
    edge.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    expect(onwidth).toHaveBeenCalledWith(shown);
  });

  it('takes the saved width while pinned, with a handle to resize it, and no scrim', () => {
    overlay(true, 520);

    expect(q('agent-overlay')!.style.getPropertyValue('--overlay-w')).toBe('520px');
    expect(q('overlay-resize')).not.toBeNull();
    expect(q('overlay-scrim')).toBeNull();
  });

  it('takes its saved width while floating, with a handle to resize it', () => {
    overlay(false, 520);

    expect(q('overlay-resize')).not.toBeNull();
    expect(q('agent-overlay')!.style.getPropertyValue('--overlay-w')).toBe('520px');
  });

  it('widens while dragging the handle, clamped, and reports the width on release', () => {
    const { onwidth } = overlay(false, 400);
    const edge = q('overlay-resize')!;
    edge.setPointerCapture = () => undefined;

    edge.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, bubbles: true }));
    edge.dispatchEvent(new PointerEvent('pointermove', { clientX: 5000, bubbles: true }));
    flushSync();
    expect(q('agent-overlay')!.style.getPropertyValue('--overlay-w')).toBe('720px');
    edge.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));

    expect(onwidth).toHaveBeenCalledWith(720);
  });
});
