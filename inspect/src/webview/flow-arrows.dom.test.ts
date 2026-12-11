import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FlowArrows from './FlowArrows.svelte';
import type { Arrow } from './flows';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const arrow = (key: string, extra: Partial<Arrow> = {}): Arrow => ({ key, from: { x: 0, y: 0 }, to: { x: 10, y: 0 }, d: 'M 0 0 C 5 0 5 0 10 0', head: 'M 10 0 L 0 2 L 0 -2 Z', dot: { x: 0, y: 0 }, source: null, target: key.split('>')[1], nav: null, ...extra });

const show = (arrows: Arrow[], props: Partial<{ active: Arrow | null; ring: { x: number; y: number; w: number; h: number } | null; onhover: (arrow: Arrow | null) => void; ontoggle: (id: string) => void }> = {}) => {
  mounted = mount(FlowArrows, { target: document.body, props: { arrows, active: null, ring: null, onhover: () => undefined, ontoggle: () => undefined, ...props } });
  flushSync();
};

describe('flow arrows', () => {
  it('draws a line and a head for each arrow, named by the pages it joins', () => {
    show([arrow('/>/pricing'), arrow('/>/about')]);

    const drawn = [...document.querySelectorAll('[data-testid="flow-arrow"]')];
    expect(drawn.map((el) => el.getAttribute('data-edge'))).toEqual(['/>/pricing', '/>/about']);
    expect(drawn[0].querySelectorAll('path')).toHaveLength(2);
  });

  it('puts a dot where each arrow starts', () => {
    show([arrow('/>/a', { dot: { x: 40, y: 50 } })]);

    const dot = document.querySelector('[data-testid="flow-dot"]')!;
    expect([dot.getAttribute('cx'), dot.getAttribute('cy')]).toEqual(['40', '50']);
  });

  it('reports the arrow under the pointer and when it leaves', () => {
    const onhover = vi.fn();
    const one = arrow('/>/a');
    show([one], { onhover });
    const dot = document.querySelector('[data-testid="flow-dot"]')!;

    dot.dispatchEvent(new MouseEvent('mouseenter'));
    dot.dispatchEvent(new MouseEvent('mouseleave'));

    expect(onhover.mock.calls).toEqual([[one], [null]]);
  });

  it('outlines the source element and the page the active arrow points to', () => {
    const one = arrow('/>/a', { source: { x: 1, y: 2, w: 30, h: 10 } });
    show([one], { active: one, ring: { x: 100, y: 0, w: 1280, h: 900 } });

    expect(document.querySelector('[data-testid="flow-source"]')?.getAttribute('width')).toBe('30');
    expect(document.querySelector('[data-testid="flow-target"]')?.getAttribute('width')).toBe('1280');
  });

  it('outlines nothing while no arrow is active', () => {
    show([arrow('/>/a')]);

    expect(document.querySelector('[data-testid="flow-source"]')).toBeNull();
    expect(document.querySelector('[data-testid="flow-target"]')).toBeNull();
  });

  it('opens a nav arrow when its dot is clicked and says how many pages it stands for', () => {
    const ontoggle = vi.fn();
    show([arrow('/>/a', { nav: { id: 'layout:4>/a', count: 3, expanded: false } })], { ontoggle });

    (document.querySelector('[data-testid="flow-dot"]') as SVGElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(ontoggle).toHaveBeenCalledWith('layout:4>/a');
    expect(document.querySelector('[data-testid="flow-nav"]')?.textContent).toBe('nav ×3');
  });

  it('does not offer to open an arrow that is not a nav', () => {
    const ontoggle = vi.fn();
    show([arrow('/>/a')], { ontoggle });

    (document.querySelector('[data-testid="flow-dot"]') as SVGElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(ontoggle).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="flow-nav"]')).toBeNull();
  });
});
