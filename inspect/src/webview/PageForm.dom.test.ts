import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import PageForm from './PageForm.svelte';
import { FormKind, Patch, sectionsOf, type FormItem } from './page-form';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const item = (key: string, section: string): FormItem => ({ key, at: key, tag: 'p', section, label: key, kind: FormKind.Short, value: key, locked: false, patch: Patch.Text });

describe('the page form', () => {
  it('shows two sections that share a heading', () => {
    const sections = sectionsOf([item('a', 'Hero'), item('b', 'Pricing'), item('c', 'Hero')]);

    mounted = mount(PageForm, { target: document.body, props: { title: 'Home', sections, base: '', ready: true, uploads: false, onset: () => undefined, onsrc: () => undefined, onalt: () => undefined, onupload: () => undefined } });
    flushSync();

    expect([...document.querySelectorAll('[data-section]')].map((s) => s.getAttribute('data-section'))).toEqual(['Hero', 'Pricing', 'Hero']);
  });
});

describe('see in the interface', () => {
  const props = { title: 'Home', base: '', ready: true, uploads: false, onset: () => undefined, onsrc: () => undefined, onalt: () => undefined, onupload: () => undefined };

  it('asks to show the element of that field', () => {
    const seen: string[] = [];
    mounted = mount(PageForm, { target: document.body, props: { ...props, sections: sectionsOf([item('a', 'Hero'), item('b', 'Hero')]), onsee: (field: FormItem) => seen.push(field.key) } });
    flushSync();

    document.querySelectorAll<HTMLButtonElement>('[data-action="see"]')[1].click();

    expect(seen).toEqual(['b']);
  });

  it('is a labelled button every field has', () => {
    mounted = mount(PageForm, { target: document.body, props: { ...props, sections: sectionsOf([item('a', 'Hero')]), onsee: () => undefined } });
    flushSync();
    const button = document.querySelector<HTMLButtonElement>('[data-action="see"]')!;

    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('aria-label')).toBe('See a in the interface');
    expect(button.title).toBe('See in the interface');
  });

  it('focuses the field when it is shown', () => {
    mounted = mount(PageForm, { target: document.body, props: { ...props, sections: sectionsOf([item('a', 'Hero')]), onsee: () => undefined } });
    flushSync();
    document.querySelector<HTMLButtonElement>('[data-action="see"]')!.click();

    expect(document.activeElement?.id).toBe('pf-a');
  });
});
