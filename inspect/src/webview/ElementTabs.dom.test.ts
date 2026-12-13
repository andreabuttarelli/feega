import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ElementTabs from './ElementTabs.svelte';
import { ElementTab } from './tabs';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('element tabs', () => {
  it('do not carry the class the right bar styles as its own tabs', () => {
    mounted = mount(ElementTabs, { target: document.body, props: { value: ElementTab.Style, issues: 3, onPage: true, onpick: () => undefined } });
    flushSync();

    const tabs = [...document.querySelectorAll('[role="tab"]')];

    expect(tabs).toHaveLength(3);
    tabs.forEach((tab) => expect(tab.classList.contains('tab')).toBe(false));
  });

  it('put the count inline after the label', () => {
    mounted = mount(ElementTabs, { target: document.body, props: { value: ElementTab.Style, issues: 3, onPage: true, onpick: () => undefined } });
    flushSync();

    expect(document.querySelector('[data-testid="element-issues-tab"]')?.textContent).toBe('Issues3');
  });

  it('list Style, SEO, Issues on a page and no SEO on a component', () => {
    mounted = mount(ElementTabs, { target: document.body, props: { value: ElementTab.Style, issues: 0, onPage: true, onpick: () => undefined } });
    flushSync();

    expect([...document.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).toEqual(['Style', 'SEO', 'Issues']);

    unmount(mounted);
    document.body.innerHTML = '';
    mounted = mount(ElementTabs, { target: document.body, props: { value: ElementTab.Style, issues: 0, onPage: false, onpick: () => undefined } });
    flushSync();

    expect(document.querySelector('[data-testid="element-seo-tab"]')).toBeNull();
  });
});
