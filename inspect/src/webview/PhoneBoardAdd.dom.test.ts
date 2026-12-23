import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PhoneBoardAdd from './PhoneBoardAdd.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('PhoneBoardAdd', () => {
  it('lists the pages of the app by name, not by path', () => {
    const onpage = vi.fn();
    mounted = mount(PhoneBoardAdd, {
      target: document.body,
      props: { pages: [{ route: '/about', label: '/about' }, { route: '/', label: '/' }], onnote: vi.fn(), onpicture: vi.fn(), onlink: vi.fn(), onpage, onclose: vi.fn() }
    });
    (document.querySelector('[data-testid="board-add-page"]') as HTMLElement).click();
    flushSync();
    const rows = [...document.querySelectorAll('[data-testid="board-add-page-row"]')];

    expect(rows.map((row) => row.textContent?.trim())).toEqual(['about', 'home']);
    (rows[0] as HTMLElement).click();
    expect(onpage).toHaveBeenCalledWith('/about');
  });
});
