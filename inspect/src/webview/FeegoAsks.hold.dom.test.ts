import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FeegoAsks from './FeegoAsks.svelte';
import { asks } from './feego-asks.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  asks.list = [];
  document.body.innerHTML = '';
});

function show(onhold: (held: boolean) => void) {
  asks.list = [{ id: 'problem', text: 'x', actions: [], dismiss: { label: 'ok', run: () => undefined }, onhold }];
  mounted = mount(FeegoAsks, { target: document.body, props: { empty: false } });
  flushSync();

  return document.querySelector('[data-testid="feego-ask"]')!;
}

describe('FeegoAsks hold', () => {
  it('holds while the pointer is on the card', () => {
    const onhold = vi.fn();
    const card = show(onhold);
    card.dispatchEvent(new Event('pointerenter'));
    card.dispatchEvent(new Event('pointerleave'));

    expect(onhold.mock.calls).toEqual([[true], [false]]);
  });

  it('holds while a button inside has focus', () => {
    const onhold = vi.fn();
    const card = show(onhold);
    card.dispatchEvent(new Event('focusin', { bubbles: true }));
    card.dispatchEvent(new Event('focusout', { bubbles: true }));

    expect(onhold.mock.calls).toEqual([[true], [false]]);
  });
});

describe('FeegoAsks release', () => {
  it('lets go when the card goes away while held', () => {
    const onhold = vi.fn();
    const card = show(onhold);
    card.dispatchEvent(new Event('pointerenter'));
    asks.list = [];
    flushSync();

    expect(onhold.mock.calls).toEqual([[true], [false]]);
  });
});
