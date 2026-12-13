import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ElementIssues from './ElementIssues.svelte';
import { Origin, type Problem } from './problem-pins';
import { Severity } from './site-issues';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const problem = (id: string, extra: Partial<Problem> = {}): Problem => ({ id, origin: Origin.Check, severity: Severity.Warning, from: 'Checks', label: 'Link', text: `text ${id}`, src: 'src/a.svelte:1:1', ...extra });

function show(items: Problem[], ignored: Problem[]) {
  const onact = vi.fn();
  mounted = mount(ElementIssues, { target: document.body, props: { items, ignored, onact } });
  flushSync();

  return onact;
}

const titles = () => [...document.querySelectorAll('[data-testid=element-issue]')].map((el) => el.querySelector('p')!.textContent);

describe('ignored problems in the Issues tab', () => {
  it('offers an Ignore action on every problem', () => {
    const onact = show([problem('a')], []);
    document.querySelector<HTMLElement>('[data-testid=element-issue-ignore]')!.click();

    expect(onact).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), 'ignore');
  });

  it('keeps them out of the list until Show ignored is switched on', () => {
    show([problem('a')], [problem('b', { ignored: true })]);
    const toggle = document.querySelector<HTMLElement>('[data-testid=show-ignored]')!;

    expect(toggle.textContent).toContain('Show ignored (1)');
    expect(titles()).toEqual(['text a']);

    toggle.click();
    flushSync();

    expect(titles()).toEqual(['text a', 'text b']);
  });

  it('restores an ignored problem', () => {
    const onact = show([], [problem('b', { ignored: true })]);
    document.querySelector<HTMLElement>('[data-testid=show-ignored]')!.click();
    flushSync();
    document.querySelector<HTMLElement>('[data-testid=element-issue-restore]')!.click();

    expect(onact).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }), 'restore');
  });

  it('has no toggle when nothing is ignored', () => {
    show([problem('a')], []);

    expect(document.querySelector('[data-testid=show-ignored]')).toBeNull();
  });
});
