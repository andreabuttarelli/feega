import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ContentEditor from './ContentEditor.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const props = { scale: 0.5, base: '', editing: false, writing: null, focusing: null, slash: null, at: async () => null, again: async () => null, probe: async () => ({}) as never, onedit: () => undefined, oninsert: () => undefined, onmedia: () => undefined, onupload: () => undefined, ondone: () => undefined };

describe('the content editor over the preview', () => {
  it('hands the wheel to the page so the preview scrolls', () => {
    const moved: number[][] = [];
    mounted = mount(ContentEditor, { target: document.body, props: { ...props, onscroll: (dx: number, dy: number) => moved.push([dx, dy]) } });
    flushSync();

    document.querySelector('[data-testid="content-editor"]')!.dispatchEvent(new WheelEvent('wheel', { deltaX: 4, deltaY: 40, bubbles: true }));

    expect(moved).toEqual([[8, 80]]);
  });

  it('leaves the page scrollbar uncovered', () => {
    mounted = mount(ContentEditor, { target: document.body, props: { ...props, onscroll: () => undefined } });
    flushSync();

    expect((document.querySelector('[data-testid="content-editor"]') as HTMLElement).style.right).toBe('7px');
  });
});
