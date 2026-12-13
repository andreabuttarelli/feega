import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Section, pageSizeOf } from './design-groups';
import PagedHarness from './PagedHarness.test.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  vi.restoreAllMocks();
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const entries = (count: number) => Array.from({ length: count }, (_, at) => `e${at}`);
const shown = () => document.querySelectorAll('[data-testid=entry]').length;
const more = () => document.querySelector('[data-testid=see-more]') as HTMLButtonElement | null;

function render(props: { items: string[]; section: Section }) {
  mounted = mount(PagedHarness, { target: document.body, props });
  flushSync();
}

const columns = (count: number) => {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => (el.hasAttribute('data-paged-grid') ? ({ gridTemplateColumns: Array(count).fill('100px').join(' ') } as CSSStyleDeclaration) : real(el, pseudo)));
};

const press = (testid: string) => {
  (document.querySelector(`[data-testid=${testid}]`) as HTMLElement).click();
  flushSync();
};

describe('Paged', () => {
  it('shows whole rows of the measured columns and counts what is left', () => {
    columns(10);
    render({ items: entries(49), section: Section.RawColours });

    expect(shown()).toBe(20);
    expect(more()!.textContent).toContain('See more (29)');
  });

  it('adds two rows per click and updates the remaining count', () => {
    columns(10);
    render({ items: entries(49), section: Section.RawColours });

    more()!.click();
    flushSync();

    expect(shown()).toBe(40);
    expect(more()!.textContent).toContain('See more (9)');
  });

  it('follows the column count of a narrower grid', () => {
    columns(6);
    render({ items: entries(49), section: Section.Colours });

    expect(shown()).toBe(12);
  });

  it('hides the button once everything is shown', () => {
    render({ items: entries(pageSizeOf(Section.Fonts, 10) + 1), section: Section.Fonts });

    more()!.click();
    flushSync();

    expect(shown()).toBe(pageSizeOf(Section.Fonts, 10) + 1);
    expect(more()).toBeNull();
  });

  it('has no button when the list fits one page', () => {
    render({ items: entries(pageSizeOf(Section.Fonts, 10)), section: Section.Fonts });

    expect(more()).toBeNull();
  });

  it('starts over at the first page when the filter changes', () => {
    render({ items: entries(40), section: Section.TextStyles });
    more()!.click();
    flushSync();
    expect(shown()).toBe(pageSizeOf(Section.TextStyles, 10) * 2);

    press('filter');

    expect(shown()).toBe(pageSizeOf(Section.TextStyles, 10));
  });

  it('keeps the expansion while the filter stays the same', () => {
    render({ items: entries(40), section: Section.TextStyles });
    more()!.click();
    flushSync();

    press('grow');

    expect(shown()).toBe(pageSizeOf(Section.TextStyles, 10) * 2);
  });
});
