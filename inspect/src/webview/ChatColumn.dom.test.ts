import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ChatColumn from './ChatColumn.svelte';
import { Face, showFace } from './chat-registry.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  showFace(Face.Chat);
  document.body.innerHTML = '';
});

describe('the chat column with controls in a sheet', () => {
  it('gives the first run the column, not a click-through layer over the chat', () => {
    showFace(Face.FirstRun);
    const shared = { context: null, focusTick: 0, tohost: () => undefined, onsee: () => undefined, capture: async () => null };
    mounted = mount(ChatColumn, { target: document.body, props: { def: { name: 'Feego', slug: 'feego', role: 'lead' } as never, store: null, project: 'site', folders: [], sheet: true, ...shared } });
    flushSync();

    expect(document.querySelector('.overlay')).toBeNull();
    expect((document.querySelector('.pane') as HTMLElement).hidden).toBe(true);
  });
});
