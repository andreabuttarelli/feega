import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('./host', () => ({ toHost: vi.fn(), fromHost: vi.fn() }));

import { ShowSource } from '../agents/show-steps';
import type { ChatRow } from '../messages';
import { ai } from './ai-state.svelte';
import ViewLine from './ViewLine.svelte';
import { view } from './view-actions.svelte';

let shown: ReturnType<typeof mount> | null = null;

function offer(chat: string | undefined, text: string) {
  view.offer = { text, request: { id: 'r', steps: [], why: text, source: ShowSource.Outside, askedAgoMs: null, chat } };
  shown = mount(ViewLine, { target: document.body });
  flushSync();
}

const read = (id: string) => document.querySelector(`[data-testid=${id}]`);

afterEach(() => {
  shown && void unmount(shown);
  shown = null;
  view.offer = null;
  document.body.innerHTML = '';
});

it('names the agent who is asking, apart from what it wants to show', () => {
  ai.chats = [{ id: 'c1', title: 'Pricing', name: 'Briciola', agent: 'claude', slug: null, updatedAt: 1, running: false } as ChatRow];
  offer('c1', 'the pricing page');

  expect(read('view-who')!.textContent).toContain('Briciola wants to show you');
  expect(read('view-who')!.querySelector('.mark')).not.toBeNull();
  expect(read('view-offer')!.textContent).toBe('the pricing page');
});

it('says your agent when no chat is behind the request', () => {
  offer(undefined, 'the pricing page');

  expect(read('view-who')!.textContent).toContain('Your agent wants to show you');
});

it('cuts long words after two lines', () => {
  offer(undefined, 'a very long message '.repeat(20));

  expect(read('view-offer')!.classList.contains('clamp')).toBe(true);
});
