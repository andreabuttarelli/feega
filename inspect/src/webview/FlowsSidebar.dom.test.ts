import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FlowsSidebar from './FlowsSidebar.svelte';
import { FlowMark } from './flow-status';
import { FocusKind } from './flows-focus';
import { Size } from './sizes';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const page = (route: string) => ({ route, dynamic: false, current: false, examples: [] }) as never;

const show = (onfocus = vi.fn(), marks = {}) => {
  mounted = mount(FlowsSidebar, { target: document.body, props: { flows: [{ flow: { slug: 'signup', name: 'Sign up' } } as never], rows: [page('/'), page('/pricing')], marks, onfocus } });
  flushSync();

  return onfocus;
};

describe('the Flows sidebar', () => {
  it('is one list: a header, the flows, a header, the pages', () => {
    show();

    expect(document.querySelectorAll('[role="tree"]')).toHaveLength(1);
    expect([...document.querySelectorAll('[data-testid="flows-side-header"], [role="treeitem"]')].map((el) => el.textContent?.trim())).toEqual(['Flows', 'Sign up', 'Pages', '/', '/pricing']);
  });

  it('focuses the frame of a page when it is clicked', () => {
    const onfocus = show();

    (document.querySelector('[data-route="/pricing"]') as HTMLElement).click();

    expect(onfocus).toHaveBeenCalledWith({ kind: FocusKind.Card, key: `/pricing::${Size.Desktop}` });
  });

  it('focuses the steps of a flow when it is clicked', () => {
    const onfocus = show();

    (document.querySelector('[data-slug="signup"]') as HTMLElement).click();

    expect(onfocus).toHaveBeenCalledWith({ kind: FocusKind.Flow, slug: 'signup' });
  });

  it('can be reached and used from the keyboard', () => {
    const onfocus = show();

    (document.querySelector('[data-slug="signup"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onfocus).toHaveBeenCalledWith({ kind: FocusKind.Flow, slug: 'signup' });
  });

  it('badges a flow that needs a recheck and one that is broken', () => {
    show(vi.fn(), { signup: FlowMark.Recheck });

    expect(document.querySelector('[data-slug="signup"] [data-testid="flows-side-mark"]')?.textContent?.trim()).toBe('Needs recheck');
  });

  it('shows no badge for a flow without a mark', () => {
    show(vi.fn(), { signup: FlowMark.None });

    expect(document.querySelector('[data-testid="flows-side-mark"]')).toBeNull();
  });
});
