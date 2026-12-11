import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ExamplePicker from './ExamplePicker.svelte';
import { ExampleKind } from './pages';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const example = (path: string, label: string) => ({ path, label, current: false, kind: ExampleKind.Found });

const show = (onpick = vi.fn()) => {
  mounted = mount(ExamplePicker, { target: document.body, props: { examples: [example('/docs/a/b', 'a / b'), example('/docs/c/d', 'c / d')], onpick } });
  flushSync();

  return onpick;
};

const open = () => {
  const trigger = document.querySelector('[data-testid="example-picker"]') as HTMLElement;
  trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  flushSync();
};

describe('the value picker of a dynamic frame', () => {
  it('shows the value now rendered', () => {
    show();

    expect(document.querySelector('[data-testid="example-picker"]')?.textContent?.trim()).toBe('a / b');
  });

  it('lists every known value when opened', async () => {
    show();
    open();
    await new Promise((r) => setTimeout(r, 50));

    expect([...document.querySelectorAll('[data-testid="example-item"]')].map((el) => el.textContent?.trim())).toEqual(['a / b', 'c / d']);
  });

  it('reports the path of the value chosen, whatever the number of params', async () => {
    const onpick = show();
    open();
    await new Promise((r) => setTimeout(r, 50));

    (document.querySelector('[data-path="/docs/c/d"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 50));

    expect(onpick).toHaveBeenCalledWith('/docs/c/d');
  });
});
