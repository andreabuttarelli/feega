vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, MessageOrigin, ToHost } from '../messages';
import { ItemKind } from '../host/ai/transcript';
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
  ai.items = [{ kind: ItemKind.User, text: 'Look at the analytics', context: null, origin: MessageOrigin.Feega, connect: [{ label: 'Google Analytics', toolkit: 'googleanalytics' }, { label: 'PostHog', toolkit: 'posthog' }] }, ...(reply ? [{ kind: ItemKind.Agent, text: reply }] : [])] as never;
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
  flushSync();

  return tohost;
}

const text = (selector: string) => document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

describe('connect cards after a task from Feega', () => {
  it('does not render a fix run task card either', () => {
    card();
    ai.items = [{ kind: ItemKind.User, text: 'Fix these', context: null, origin: MessageOrigin.Feega, task: { title: 'Fixing 1 problem on /', rows: [{ label: 'Low contrast', where: 'a.svelte:3', at: null }], queued: 0 } }, { kind: ItemKind.Agent, text: 'On it.' }] as never;
    flushSync();

    expect(document.body.textContent).not.toContain('Fixing 1 problem');
    expect(document.body.textContent).not.toContain('Low contrast');
    expect(document.body.textContent).toContain('On it.');
  });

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
