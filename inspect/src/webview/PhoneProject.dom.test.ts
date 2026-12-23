import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PhoneProject from './PhoneProject.svelte';
import { NavTab } from './phone';
import type { ProjectItem } from './phone-project';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const item = (id: string, image: string | null = null): ProjectItem => ({ id, name: id, note: `/${id}`, current: false, image });
const many = (count: number) => Array.from({ length: count }, (_, at) => item(`page${at}`));

function shown(pages: ProjectItem[], tab: NavTab = NavTab.Pages) {
  const onnew = vi.fn();
  const onopen = vi.fn();
  mounted = mount(PhoneProject, { target: document.body, props: { tone: { bg: null, ink: '#fff' }, tab, pages, boards: [], flows: [], ontab: vi.fn(), onopen, onnew } });
  flushSync();

  return { onnew, onopen };
}

const search = () => document.querySelector('[data-testid="project-search"]') as HTMLInputElement | null;
const names = () => [...document.querySelectorAll('[data-testid="project-item"] b')].map((one) => one.textContent);
const type = (input: HTMLInputElement, text: string) => {
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};

describe('your project sheet', () => {
  it('has no search for twelve items or fewer', () => {
    shown(many(12));

    expect(search()).toBeNull();
  });

  it('searches past twelve items', () => {
    shown(many(13));
    type(search()!, 'page12');

    expect(names()).toEqual(['page12']);
  });

  it('shows the snapshot of a page and a plain tile when there is none', () => {
    shown([item('a', 'data:image/png;base64,x'), item('b')]);

    expect(document.querySelectorAll('img')).toHaveLength(1);
    expect(document.querySelector('.title')?.textContent).toBe('b');
  });

  it('opens an item', () => {
    const { onopen } = shown([item('a')]);
    (document.querySelector('[data-testid="project-item"]') as HTMLButtonElement).click();

    expect(onopen).toHaveBeenCalledWith(NavTab.Pages, 'a');
  });

  it('asks for a name before making a new page, and refuses an empty one', () => {
    const { onnew } = shown([item('a')]);
    (document.querySelector('[data-testid="project-new"]') as HTMLButtonElement).click();
    flushSync();
    (document.querySelector('[data-testid="project-new-make"]') as HTMLButtonElement).click();
    expect(onnew).not.toHaveBeenCalled();

    type(document.querySelector('[data-testid="project-new-name"]') as HTMLInputElement, 'about');
    (document.querySelector('[data-testid="project-new-make"]') as HTMLButtonElement).click();

    expect(onnew).toHaveBeenCalledWith(NavTab.Pages, 'about');
  });

  it('makes a new board at once', () => {
    const { onnew } = shown([], NavTab.Boards);
    (document.querySelector('[data-testid="project-new"]') as HTMLButtonElement).click();

    expect(onnew).toHaveBeenCalledWith(NavTab.Boards, '');
  });

  it('offers nothing new on flows', () => {
    shown([], NavTab.Flows);

    expect(document.querySelector('[data-testid="project-new"]')).toBeNull();
  });
});
