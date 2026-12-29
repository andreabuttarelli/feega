import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost } from '../messages';
import { ai, chatState } from './ai-state.svelte';
import ChatColumn from './ChatColumn.svelte';
import { chatPanels } from './chat-panels-state.svelte';
import { EMPTY_PANELS, open } from './chat-panels';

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
