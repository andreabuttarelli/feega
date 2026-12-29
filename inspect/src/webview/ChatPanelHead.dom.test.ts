import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChatPanelHead from './ChatPanelHead.svelte';
import { PanelSide } from './chat-panels';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the head of a chat panel', () => {
  it('reads close, name, dock, grip', () => {
    const onclose = vi.fn();
    mounted = mount(ChatPanelHead, { target: document.body, props: { chat: 'a', tohost: () => {}, name: 'Giulia', side: PanelSide.Left, docked: false, dockable: true, onclose, ondock: () => {}, onfloat: () => {}, onside: () => {} } });
    flushSync();
    const parts = [...document.querySelectorAll<HTMLElement>('[data-testid]')].map((one) => one.dataset.testid);

    expect(parts).toEqual(['panel-head', 'panel-close', 'feego-face', 'living-face', 'panel-title', 'panel-dock', 'chat-grip']);
    document.querySelector<HTMLButtonElement>('[data-testid=panel-close]')!.click();
    expect(onclose).toHaveBeenCalledOnce();
  });
});
