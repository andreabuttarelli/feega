import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { PAGE_SIZE, Section } from './design-groups';
import PagedHarness from './PagedHarness.test.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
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

const press = (testid: string) => {
  (document.querySelector(`[data-testid=${testid}]`) as HTMLElement).click();
  flushSync();
};

describe('Paged', () => {
  it('shows the first page of the section and counts what is left', () => {
    render({ items: entries(49), section: Section.RawColours });

    expect(shown()).toBe(PAGE_SIZE[Section.RawColours]);
    expect(more()!.textContent).toContain(`See more (${49 - PAGE_SIZE[Section.RawColours]})`);
  });

  it('adds one page per click and updates the remaining count', () => {
    render({ items: entries(49), section: Section.RawColours });
    const size = PAGE_SIZE[Section.RawColours];

    more()!.click();
    flushSync();

    expect(shown()).toBe(size * 2);
    expect(more()!.textContent).toContain(`See more (${49 - size * 2})`);
  });

  it('hides the button once everything is shown', () => {
    render({ items: entries(PAGE_SIZE[Section.Fonts] + 1), section: Section.Fonts });

    more()!.click();
    flushSync();

    expect(shown()).toBe(PAGE_SIZE[Section.Fonts] + 1);
    expect(more()).toBeNull();
  });

  it('has no button when the list fits one page', () => {
    render({ items: entries(PAGE_SIZE[Section.Fonts]), section: Section.Fonts });

    expect(more()).toBeNull();
  });

  it('starts over at the first page when the filter changes', () => {
    render({ items: entries(40), section: Section.TextStyles });
    more()!.click();
    flushSync();
    expect(shown()).toBe(PAGE_SIZE[Section.TextStyles] * 2);

    press('filter');

    expect(shown()).toBe(PAGE_SIZE[Section.TextStyles]);
  });

  it('keeps the expansion while the filter stays the same', () => {
    render({ items: entries(40), section: Section.TextStyles });
    more()!.click();
    flushSync();

    press('grow');

    expect(shown()).toBe(PAGE_SIZE[Section.TextStyles] * 2);
  });
});
