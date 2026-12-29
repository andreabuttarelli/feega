import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost, ToView, type HostMessage } from '../messages';
import { ai, aiHeard, chatState } from './ai-state.svelte';
import ChatColumn from './ChatColumn.svelte';
import { chatPanels } from './chat-panels-state.svelte';
import { EMPTY_PANELS, open } from './chat-panels';
import { nameOf } from './chat-face';
import { askFromApp, answerAsk } from './feego-asks.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  chatPanels.set(EMPTY_PANELS);
  Object.assign(ai, { chats: [], listed: false });
  document.body.innerHTML = '';
});

const row = (id: string) => ({ id, agent: 'claude', slug: 'feego', parent: null, title: `chat ${id}`, updatedAt: 1, createdAt: 1 });

const tap = (selector: string) => {
  const found = document.querySelector<HTMLButtonElement>(selector)!;
  found.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  found.dispatchEvent(new Event('pointerup', { bubbles: true }));
  found.click();
  flushSync();
};

describe('a chat open at the side', () => {
  it('cannot be chosen again from the main chat menu', () => {
    Object.assign(ai, { chats: [row('a'), row('b')], listed: true });
    const store = chatState();
    Object.assign(store, { chat: 'a', agent: 'claude', state: AiState.Ready });
    chatPanels.set(open(EMPTY_PANELS, 'b'));
    const tohost = vi.fn();
    const shared = { context: null, focusTick: 0, tohost, onsee: () => undefined, capture: async () => null };
    mounted = mount(ChatColumn, { target: document.body, props: { def: { name: 'Feego', slug: 'feego', role: 'lead' } as never, store, project: 'site', folders: [], panels: true, ...shared } });
    flushSync();

    const main = '[data-testid="chat-column"]';
    tap(`${main} [data-testid="ai-more"]`);
    const history = [...document.querySelectorAll<HTMLButtonElement>(`${main} [data-testid="feego-menu"] button`)].find((one) => one.textContent?.trim().startsWith('chats'))!;
    history.click();
    flushSync();

    const [current, side] = ['a', 'b'].map((id) => document.querySelector<HTMLButtonElement>(`${main} [data-chat="${id}"] .fm-chat-open`)!);
    expect(side.disabled).toBe(true);
    expect(side.getAttribute('aria-disabled')).toBe('true');
    expect(side.textContent).toContain('open');
    expect(current.disabled).toBe(false);
    side.click();
    expect(tohost).not.toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiOpen, chat: 'b', request: undefined }));
  });
});

describe('only the main chat asks', () => {
  const welcomed = createRawSnippet((_slug: () => string | null, name: () => string | null) => ({ render: () => `<p data-testid="welcome">Hi, I'm ${name?.()}</p>` }));
  const later = { label: 'not now', run: () => undefined };

  async function beside() {
    Object.assign(ai, { chats: [row('a'), row('b')], listed: true, agentsHeard: true, agents: [{ id: 'claude', label: 'Claude Code', installed: true, adapter: false, install: '' }] });
    const store = chatState();
    Object.assign(store, { chat: 'a', agent: 'claude', state: AiState.Ready });
    chatPanels.set(open(EMPTY_PANELS, 'b'));
    const tohost = vi.fn((message: HostMessage) => message.kind === ToHost.AiOpen && aiHeard({ kind: ToView.AiChat, chat: 'b', agent: 'claude', state: AiState.Ready, items: [], modes: [], mode: null, configs: [], request: message.request } as never));
    const shared = { context: null, focusTick: 0, tohost, onsee: () => undefined, capture: async () => null, opening: welcomed, greeting: true };
    mounted = mount(ChatColumn, { target: document.body, props: { def: { name: 'Designer', slug: 'feego', role: 'lead' } as never, store, defs: [{ name: 'Designer', slug: 'feego', role: 'lead' } as never], project: 'site', folders: [], panels: true, ...shared } });
    flushSync();
    await Promise.resolve();
    flushSync();

    return ['chat-column', 'chat-panel'].map((id) => document.querySelector(`[data-testid="${id}"]`)!);
  }

  it('shows the welcome once, under the chat own name', async () => {
    const [main, side] = await beside();

    expect(main.querySelector('[data-testid="welcome"]')?.textContent).toBe(`Hi, I'm ${nameOf(ai.chats, 'a')}`);
    expect(side.querySelector('[data-testid="welcome"]')).toBeNull();
    expect([main, side].map((chat) => chat.querySelector('textarea')?.placeholder)).toEqual(['ask me anything', 'ask me anything']);
  });

  it('keeps the asks of the app in the main chat', async () => {
    askFromApp({ id: 'one', text: 'share it', actions: [], dismiss: later });
    const [main, side] = await beside();

    expect(main.querySelector('[data-testid="feego-ask"]')).not.toBeNull();
    expect(side.querySelector('[data-testid="feego-ask"]')).toBeNull();
    answerAsk('one', later);
  });
});
