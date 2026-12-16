vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, MessageOrigin, ToHost, type HostMessage } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import AiPanel from './AiPanel.svelte';
import { ai, chatState } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

const PROMPT = 'Fix a problem on the page /.\nProblem: Text cut off on a phone.\nFind the cause in the code and fix it.';
const TASK = {
  title: 'Fixing 2 problems on /',
  rows: [{ label: 'Text cut off on a phone', where: 'src/routes/+page.svelte:12', at: { file: 'src/routes/+page.svelte', line: 12, col: 3 } }, { label: 'Image without alt text', where: '/', at: null }],
  queued: 4
};

function panelWith(items: unknown[], host = vi.fn<(m: HostMessage) => void>()) {
  const store = chatState();
  store.items = items as never;
  store.state = AiState.Ready;
  ai.agents = [{ id: 'opencode', label: 'OpenCode', installed: true, install: '' } as never];
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost: host, capture: async () => null, onconnect: vi.fn(), store } });
  flushSync();

  return host;
}

describe('a prompt Feega wrote', () => {
  const feega = { kind: ItemKind.User, text: PROMPT, context: null, origin: MessageOrigin.Feega, task: TASK };

  it('is a task card, never the user bubble', () => {
    panelWith([feega]);

    expect(q('task-card')).not.toBeNull();
    expect(document.querySelector('.user')).toBeNull();
    expect(q('task-card-title')?.textContent).toBe('Fixing 2 problems on /');
    expect(document.querySelector('details')?.open).toBe(false);
  });

  it('lists the problems and says how many wait for the next run', () => {
    panelWith([feega]);

    expect(document.querySelectorAll('[data-testid="task-card-row"]')).toHaveLength(2);
    expect(q('task-card-queued')?.textContent).toBe('4 more wait for the next run');
  });

  it('opens the source of a problem on a click', () => {
    const host = panelWith([feega]);

    (document.querySelector('[data-testid="task-card-row"] button') as HTMLElement).click();

    expect(host).toHaveBeenCalledWith({ kind: ToHost.Open, at: { file: 'src/routes/+page.svelte', line: 12, col: 3 } });
  });

  it('keeps the full instructions behind a disclosure', () => {
    panelWith([feega]);

    expect(q('task-card-instructions')?.textContent).toContain('Find the cause in the code and fix it.');
  });
});

describe('a prompt the user wrote', () => {
  it('stays a bubble, with or without an origin', () => {
    panelWith([{ kind: ItemKind.User, text: 'make it rounder', context: null }, { kind: ItemKind.User, text: 'again', context: null, origin: MessageOrigin.User }]);

    expect(document.querySelectorAll('.user')).toHaveLength(2);
    expect(q('task-card')).toBeNull();
  });
});
