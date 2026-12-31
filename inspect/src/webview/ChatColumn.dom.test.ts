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
  it('gives another face the column, not a click-through layer over the chat', () => {
    showFace(Face.Swipes);
    const shared = { context: null, focusTick: 0, tohost: () => undefined, onsee: () => undefined, capture: async () => null };
    mounted = mount(ChatColumn, { target: document.body, props: { def: { name: 'Feego', slug: 'feego', role: 'lead' } as never, store: null, project: 'site', folders: [], sheet: true, ...shared } });
    flushSync();

    expect((document.querySelector('.pane') as HTMLElement).hidden).toBe(true);
  });

  it('keeps the chat in full view while an element is edited by hand', () => {
    showFace(Face.Controls);
    const shared = { context: null, focusTick: 0, tohost: () => undefined, onsee: () => undefined, capture: async () => null };
    mounted = mount(ChatColumn, { target: document.body, props: { def: { name: 'Feego', slug: 'feego', role: 'lead' } as never, store: null, project: 'site', folders: [], sheet: true, ...shared } });
    flushSync();

    expect((document.querySelector('.pane') as HTMLElement).hidden).toBe(false);
    expect(document.querySelector('[data-testid=face-controls]')).toBeNull();
  });
});
