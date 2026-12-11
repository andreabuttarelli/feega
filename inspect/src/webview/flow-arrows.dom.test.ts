import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import FlowArrows from './FlowArrows.svelte';
import type { Arrow } from './flows';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const arrow = (key: string): Arrow => ({ key, from: { x: 0, y: 0 }, to: { x: 10, y: 0 }, d: 'M 0 0 C 5 0 5 0 10 0', head: 'M 10 0 L 0 2 L 0 -2 Z' });

describe('flow arrows', () => {
  it('draws a line and a head for each arrow, named by the pages it joins', () => {
    mounted = mount(FlowArrows, { target: document.body, props: { arrows: [arrow('/>/pricing'), arrow('/>/about')] } });
    flushSync();

    const drawn = [...document.querySelectorAll('[data-testid="flow-arrow"]')];
    expect(drawn.map((el) => el.getAttribute('data-edge'))).toEqual(['/>/pricing', '/>/about']);
    expect(drawn[0].querySelectorAll('path')).toHaveLength(2);
  });
});
