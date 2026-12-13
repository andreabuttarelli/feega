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
    mounted = mount(ContentEditor, { target: document.body, props: { ...props, onscroll: (dx: number, dy: number) => moved.push([dx, dy]), followed: null, ontrack: () => undefined, seen: null } });
    flushSync();

    document.querySelector('[data-testid="content-editor"]')!.dispatchEvent(new WheelEvent('wheel', { deltaX: 4, deltaY: 40, bubbles: true }));

    expect(moved).toEqual([[8, 80]]);
  });

  it('leaves the page scrollbar uncovered', () => {
    mounted = mount(ContentEditor, { target: document.body, props: { ...props, onscroll: () => undefined, seen: null, followed: null, ontrack: () => undefined } });
    flushSync();

    expect((document.querySelector('[data-testid="content-editor"]') as HTMLElement).style.right).toBe('7px');
  });
});

describe('the boxes over the preview while it scrolls', () => {
  const pick = { source: { file: 'a.html', line: 3, col: 1 }, tag: 'p', rect: { x: 10, y: 20, width: 100, height: 30 }, instances: 1 };

  async function hover(extra: object) {
    const followed: unknown[] = [];
    mounted = mount(ContentEditor, { target: document.body, props: { ...props, at: async () => pick as never, onscroll: () => undefined, seen: null, followed: null, ontrack: (source: unknown) => followed.push(source), ...extra } });
    flushSync();
    document.querySelector('[data-testid="content-editor"]')!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    await new Promise((done) => setTimeout(done));
    flushSync();

    return followed;
  }

  it('asks the page to follow the hovered element', async () => {
    expect(await hover({})).toContainEqual({ file: 'a.html', line: 3, col: 1 });
  });

  it('draws the hover box where the page says the element is now', async () => {
    await hover({ followed: { x: 10, y: -200, width: 100, height: 30 } });

    expect((document.querySelector('[data-testid="hover-outline"]') as HTMLElement).style.top).toBe('-100px');
  });

  it('clips what scrolled out of the preview', () => {
    mounted = mount(ContentEditor, { target: document.body, props: { ...props, onscroll: () => undefined, seen: null, followed: null, ontrack: () => undefined } });
    flushSync();

    expect(getComputedStyle(document.querySelector('[data-testid="content-editor"]')!).overflow).toBe('hidden');
  });
});
