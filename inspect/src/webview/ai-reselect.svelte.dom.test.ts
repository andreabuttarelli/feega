import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import { AiState, ToHost } from '../messages';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

const TITLE = 'Feega selection\nsource: src/App.svelte:1:1\nselector: h1';
const LINK = 'Feega selection\nsource: src/App.svelte:2:1\nselector: a';

it('sends an element picked again after another one', () => {
  Object.assign(ai, { agents: [{ id: 'claude', label: 'Claude Code', installed: true }], agent: 'claude', state: AiState.Ready, items: [] });
  const selection = $state({ context: TITLE });
  const tohost = vi.fn();
  const mounted = mount(AiPanel, { target: document.body, props: { get context() { return selection.context; }, tohost, capture: async () => null } });
  const say = (text: string) => {
    const input = document.querySelector<HTMLTextAreaElement>('[data-testid=ai-input]')!;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();
    ai.state = AiState.Ready;
    flushSync();
  };
  flushSync();

  say('How big is this?');
  selection.context = LINK;
  flushSync();
  selection.context = TITLE;
  flushSync();
  say('Make it bigger');

  const sent = tohost.mock.calls.map(([message]) => message).filter((message) => message.kind === ToHost.AiSend);
  expect(sent.map((message) => message.context)).toEqual([TITLE, TITLE]);
  unmount(mounted);
});
