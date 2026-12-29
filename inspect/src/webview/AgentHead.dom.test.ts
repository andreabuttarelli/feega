import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AgentHead from './AgentHead.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const at = (target: Element, type: string, clientX: number, detail = 1) => {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 10, detail }));
  flushSync();
};

const head = () => {
  mounted = mount(AgentHead, { target: document.body, props: { chat: 'a', name: 'Giulia', nameId: 'panel-title', tohost: vi.fn() } });
  flushSync();

  return document.querySelector<HTMLButtonElement>('[data-chat-agent]')!;
};

const menu = () => document.querySelector('[data-testid=feego-face-menu]');

describe('the agent at the top of a chat', () => {
  it('opens its menu on a click', () => {
    const name = head();
    at(name, 'pointerdown', 100);
    at(name, 'click', 101);

    expect(menu()?.textContent).toContain('avatar');
    expect(menu()?.textContent).toContain('routines');
  });

  it('does not open after a press that dragged the chat', () => {
    const name = head();
    at(name, 'pointerdown', 100);
    at(name, 'click', 140);

    expect(menu()).toBeNull();
  });
});
