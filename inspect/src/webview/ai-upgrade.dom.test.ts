vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost, type HostMessage } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import { NO_UPGRADE, Phase, type Upgrade } from '../host/ai/model-upgrade';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const memory = () => {
  const values = new Map<string, string>();

  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), removeItem: (key: string) => void values.delete(key) };
};

const TO = { id: 'opus', name: 'Opus 5.6' };

let storage = memory();

const open = (upgrade: Upgrade) => {
  vi.stubGlobal('localStorage', storage);
  const tohost = vi.fn<(message: HostMessage) => void>();
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  ai.agent = 'claude';
  ai.state = AiState.Ready;
  ai.items = [{ kind: ItemKind.User, text: 'first', context: null }];
  ai.upgrade = upgrade;
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
  flushSync();

  return tohost;
};

const line = () => document.querySelector<HTMLElement>('[data-testid="ai-upgrade"]');

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.items = [];
  ai.agent = null;
  ai.agents = [];
  ai.upgrade = NO_UPGRADE;
  storage = memory();
  vi.unstubAllGlobals();
});

describe('the model upgrade line', () => {
  it('offers the newer model next to the picker', () => {
    open({ phase: Phase.Offered, to: TO });

    expect(line()?.textContent).toContain('Opus 5.6 is available');
    expect(line()?.querySelector('[data-testid="ai-upgrade-action"]')?.textContent).toBe('Switch');
  });

  it('keeps the line out of the button row so a narrow chat does not cut it', () => {
    open({ phase: Phase.Waiting, to: TO });

    expect(line()?.closest('.composer')).toBeNull();
  });

  it('asks the host to switch on one click', () => {
    const tohost = open({ phase: Phase.Offered, to: TO });

    document.querySelector<HTMLButtonElement>('[data-testid="ai-upgrade-action"]')!.click();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiUpgradeSwitch });
  });

  it('says the switch waits for the reply, with nothing to click', () => {
    open({ phase: Phase.Waiting, to: TO });

    expect(line()?.textContent).toContain('Switching when this reply ends');
    expect(line()?.querySelector('button')).toBeNull();
  });

  it('shows the reason and a retry when the change failed', () => {
    open({ phase: Phase.Failed, to: TO, reason: 'offline' });

    expect(line()?.textContent).toContain('Could not switch to Opus 5.6: offline');
    expect(line()?.querySelector('[data-testid="ai-upgrade-action"]')?.textContent).toBe('Retry');
  });

  it('is not there when nothing is offered', () => {
    open(NO_UPGRADE);

    expect(line()).toBeNull();
  });

  it('is dismissed for that model and stays dismissed', () => {
    open({ phase: Phase.Offered, to: TO });

    document.querySelector<HTMLButtonElement>('[data-testid="ai-upgrade-dismiss"]')!.click();
    flushSync();

    expect(line()).toBeNull();
    unmount(mounted!);
    document.body.innerHTML = '';
    open({ phase: Phase.Offered, to: TO });
    expect(line()).toBeNull();
  });
});
