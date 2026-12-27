import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hold } from '../messages';
import PageForm from './PageForm.svelte';
import { FormKind, Lock, Patch, Viewer, sectionsOf, type FormItem } from './page-form';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const item = (key: string, section: string): FormItem => ({ key, at: key, tag: 'p', section, label: key, kind: FormKind.Short, value: key, lock: Lock.Open, locked: false, patch: Patch.Text });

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

describe('locks in the page form', () => {
  const base = { title: 'Home', base: '', ready: true, uploads: false, onset: () => undefined, onsrc: () => undefined, onalt: () => undefined, onupload: () => undefined };
  const field = (key: string, lock: Lock, locked = lock === Lock.Code): FormItem => ({ ...item(key, 'Hero'), lock, locked });
  const byId = (id: string) => [...document.querySelectorAll<HTMLButtonElement>(`[data-testid="${id}"]`)];

  function shown(items: FormItem[], viewer: Viewer) {
    const calls = { hold: vi.fn(), agent: vi.fn(), copy: vi.fn() };
    mounted = mount(PageForm, { target: document.body, props: { ...base, sections: sectionsOf(items), viewer, onhold: calls.hold, onagent: calls.agent, oncopy: calls.copy } });
    flushSync();

    return calls;
  }

  it('the developer locks an open field and opens a locked one', () => {
    const calls = shown([field('a', Lock.Open), field('b', Lock.Held, false)], Viewer.Developer);

    byId('field-hold').forEach((button) => button.click());

    expect(calls.hold.mock.calls.map(([one, hold]) => [one.key, hold])).toEqual([['a', Hold.Held], ['b', Hold.Open]]);
  });

  it('unlocking code fields collects them and asks the agent once', () => {
    const calls = shown([field('a', Lock.Code), field('b', Lock.Code)], Viewer.Developer);

    byId('field-unlock').forEach((button) => (button.click(), button.click(), button.click()));
    flushSync();
    byId('unlock-agent')[0].click();
    flushSync();

    expect(byId('unlock-agent')[0]?.textContent ?? '').toBe('');
    expect(calls.agent).toHaveBeenCalledOnce();
    expect(calls.agent.mock.calls[0][0]).toContain('2 fields');
  });

  it('a client sees no lock controls and no mention of a developer', () => {
    shown([field('a', Lock.Held, true), field('b', Lock.Code)], Viewer.Client);

    expect(byId('field-hold')).toHaveLength(0);
    expect(byId('field-unlock')).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/developer/i);
  });
});

describe('image preview object URLs', () => {
  const imageItem = (value = '/old.png', choices: string[] = ['/picked.png']): FormItem => ({
    key: 'hero',
    at: 'hero',
    tag: 'img',
    section: 'Hero',
    label: 'Hero',
    kind: FormKind.Image,
    value,
    choices,
    lock: Lock.Open,
    locked: false,
    patch: Patch.None
  });

  function uploadFile(name: string) {
    const input = document.querySelector<HTMLInputElement>('[data-testid="form-file"]')!;
    const file = new File(['img'], name, { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  }

  function stubObjectUrls() {
    let nextId = 0;
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    const create = vi.fn(() => `blob:test-${++nextId}`);
    const revoke = vi.fn();

    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;

    return {
      create,
      revoke,
      restore: () => {
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
      }
    };
  }

  let restoreUrls: (() => void) | null = null;

  afterEach(() => {
    restoreUrls?.();
    restoreUrls = null;
  });

  it('revokes the previous blob URL when replaced by another upload or a choice', () => {
    const stub = stubObjectUrls();
    restoreUrls = stub.restore;
    const base = { title: 'Home', base: '', ready: true, uploads: true, onset: () => undefined, onsrc: () => undefined, onalt: () => undefined, onupload: () => undefined };

    mounted = mount(PageForm, { target: document.body, props: { ...base, sections: sectionsOf([imageItem()]) } });
    flushSync();

    uploadFile('first.png');
    expect(stub.revoke).not.toHaveBeenCalled();

    uploadFile('second.png');
    expect(stub.revoke).toHaveBeenCalledWith('blob:test-1');

    document.querySelector<HTMLButtonElement>('[data-action="replace"]')!.click();
    flushSync();
    document.querySelector<HTMLButtonElement>('[data-choice="/picked.png"]')!.click();
    flushSync();

    expect(stub.revoke).toHaveBeenCalledWith('blob:test-2');
  });

  it('revokes active blob URLs on unmount', () => {
    const stub = stubObjectUrls();
    restoreUrls = stub.restore;
    const base = { title: 'Home', base: '', ready: true, uploads: true, onset: () => undefined, onsrc: () => undefined, onalt: () => undefined, onupload: () => undefined };

    mounted = mount(PageForm, { target: document.body, props: { ...base, sections: sectionsOf([imageItem()]) } });
    flushSync();

    uploadFile('first.png');
    expect(stub.revoke).not.toHaveBeenCalled();

    unmount(mounted);
    mounted = null;

    expect(stub.revoke).toHaveBeenCalledWith('blob:test-1');
  });
});
