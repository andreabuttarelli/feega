// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it } from 'vitest';
import { AiState } from '../messages';
import { ai, chatState } from './ai-state.svelte';
import ChatColumn from './ChatColumn.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  Object.assign(ai, { chats: [], listed: false, agentsHeard: false, agents: [] });
  document.body.innerHTML = '';
});

it('keeps the typed message when the chat takes the whole window', () => {
  const row = { id: 'a', agent: 'claude', slug: 'feego', parent: null, title: 'chat a', updatedAt: 1, createdAt: 1 };
  Object.assign(ai, { chats: [row], listed: true, agentsHeard: true, agents: [{ id: 'claude', label: 'Claude Code', installed: true, adapter: false, install: '' }] });
  const store = chatState();
  Object.assign(store, { chat: 'a', agent: 'claude', state: AiState.Ready });
  const shared = { context: null, focusTick: 0, tohost: () => undefined, onsee: () => undefined, capture: async () => null };
  const props = $state({ def: { name: 'Feego', slug: 'feego', role: 'lead' } as never, store, project: 'site', folders: [], alone: false, floating: false, ...shared });
  mounted = mount(ChatColumn, { target: document.body, props });
  flushSync();

  const field = document.querySelector<HTMLTextAreaElement>('[data-testid=ai-input]')!;
  field.value = 'half typed';
  field.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  expect(store.typed).toBe('half typed');

  props.alone = true;
  props.floating = false;
  flushSync();

  expect(document.querySelector('[data-testid=ai-input]')).toBe(field);
  expect(field.value).toBe('half typed');
});
