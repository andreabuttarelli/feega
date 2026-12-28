import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CompactChoice } from '../host/ai/auto-compact';
import Choice from './CompactChoice.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (props: object) => {
  const onchange = vi.fn();
  mounted = mount(Choice, { target: document.body, props: { setting: { kind: CompactChoice.Agent }, limit: 450_000, supported: true, who: 'Cursor', onchange, ...props } });
  flushSync();

  return onchange;
};

const options = () => [...document.querySelectorAll('option')].map((each) => each.textContent);

describe('the compact choice', () => {
  it('hides presets above the model limit', () => {
    show({});

    expect(options()).toEqual(["Agent's limit", '300K', '400K', 'Custom']);
  });

  it('offers only the agent\'s limit and a custom number while the limit is unknown', () => {
    show({ limit: null });

    expect(options()).toEqual(["Agent's limit", 'Custom']);
  });

  it('says who decides when the provider has no setting, with no control', () => {
    show({ supported: false });

    expect(document.querySelector('[data-testid=compact-decided]')?.textContent).toBe('Decided by Cursor');
    expect(document.querySelector('select')).toBeNull();
  });

  it('accepts 250k, and refuses a number above the limit or below the minimum', () => {
    const onchange = show({});
    const select = document.querySelector('select') as HTMLSelectElement;
    select.value = 'custom';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    const field = document.querySelector('[data-testid=compact-custom]') as HTMLInputElement;

    for (const [typed, expected] of [['250k', 1], ['900k', 1], ['50k', 1]] as const) {
      field.value = typed;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();
      expect(onchange).toHaveBeenCalledTimes(expected);
    }
    expect(onchange).toHaveBeenCalledWith({ kind: CompactChoice.Tokens, tokens: 250_000 });
  });
});
