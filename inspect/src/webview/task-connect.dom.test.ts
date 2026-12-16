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
import { connectors } from './connectors.svelte';
import { AppCategory, AppsStep } from '../host/apps-view';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

function card(reply?: string) {
  const tohost = vi.fn();
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  ai.agent = 'claude';
  ai.state = AiState.Ready;
  ai.items = [{ kind: ItemKind.User, text: 'Look at the analytics', context: null, origin: TaskOrigin.Feega, connect: [{ label: 'Google Analytics', toolkit: 'googleanalytics' }, { label: 'PostHog', toolkit: 'posthog' }] }, ...(reply ? [{ kind: ItemKind.Agent, text: reply }] : [])] as never;
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
  flushSync();

  return tohost;
}

const text = (selector: string) => document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

describe('connect cards after a task from Feega', () => {
  it('shows the agent explanation above the cards', () => {
    card('To tell you which pages bring visitors, I need your analytics.');
    const reason = document.querySelector('.reply')!;
    const cards = document.querySelector('.connects')!;

    expect(reason.compareDocumentPosition(cards) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('does not render the Feega task itself', () => {
    card();

    expect(document.querySelector('[data-testid="ai-task"]')).toBeNull();
    expect(document.body.textContent).not.toContain('Look at the analytics');
  });

  it('shows one card per app with icon, name, status and Connect', () => {
    card();

    expect(document.querySelectorAll('[data-testid^="ai-connect-card-"]')).toHaveLength(2);
    expect(document.querySelector('[data-testid="ai-connect-card-posthog"] svg')).not.toBeNull();
    expect(text('[data-testid="ai-connect-card-posthog"]')).toContain('PostHog');
    expect(text('[data-testid="ai-connect-card-posthog"]')).toContain('Not connected');
    expect(text('[data-testid="ai-connect-posthog"]')).toBe('Connect');
  });

  it('Connect asks the host to connect that app', () => {
    const tohost = card();
    document.querySelector<HTMLElement>('[data-testid="ai-connect-posthog"]')!.click();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.ConnectApp, toolkit: 'posthog' });
  });

  it('a connected app shows its status and Manage', () => {
    connectors.view = { step: AppsStep.Ready, team: 'T', canManage: true, toolkits: [{ slug: 'posthog', name: 'PostHog', description: '', logo: null, category: AppCategory.Analytics, recommended: true, connected: true }] };
    card();

    expect(text('[data-testid="ai-connect-card-posthog"]')).toContain('Connected');
    expect(text('[data-testid="ai-connect-posthog"]')).toBe('Manage');
    connectors.view = null;
  });
});
