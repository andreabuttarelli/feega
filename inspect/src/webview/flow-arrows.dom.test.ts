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

const arrow = (key: string, extra: Partial<Arrow> = {}): Arrow => ({ key, from: { x: 0, y: 0 }, to: { x: 10, y: 0 }, d: 'M 0 0 C 5 0 5 0 10 0', heading: { x: 1, y: 0 }, dot: { x: 0, y: 0 }, source: null, target: key.split('>')[1], nav: null, tree: false, links: [], ...extra });

const show = (arrows: Arrow[], props: Partial<{ active: Arrow | null; ring: { x: number; y: number; w: number; h: number } | null; onhover: (arrow: Arrow | null) => void; ontoggle: (id: string) => void }> = {}) => {
  mounted = mount(FlowArrows, { target: document.body, props: { arrows, scale: 1, active: null, ring: null, onhover: () => undefined, ontoggle: () => undefined, ...props } });
  flushSync();
};

describe('flow arrows', () => {
  it('draws a line and a head for each arrow, named by the pages it joins', () => {
    show([arrow('/>/pricing'), arrow('/>/about')]);

    const drawn = [...document.querySelectorAll('[data-testid="flow-arrow"]')];
    expect(drawn.map((el) => el.getAttribute('data-edge'))).toEqual(['/>/pricing', '/>/about']);
    expect(drawn[0].querySelectorAll('path.line, path.head')).toHaveLength(2);
  });

  it('puts a dot where each arrow starts', () => {
    show([arrow('/>/a', { dot: { x: 40, y: 50 } })]);

    const dot = document.querySelector('[data-testid="flow-dot"]')!;
    expect([dot.getAttribute('cx'), dot.getAttribute('cy')]).toEqual(['40', '50']);
  });

  it('rings the element an anchored arrow starts from, and only then', () => {
    show([arrow('a>b', { anchored: true, source: { x: 10, y: 20, w: 80, h: 30 } }), arrow('b>c', { source: { x: 1, y: 2, w: 3, h: 4 } }), arrow('c>d', { anchored: true, source: null })]);

    const rings = [...document.querySelectorAll('[data-testid="flow-ring"]')];
    expect(rings.map((ring) => [ring.getAttribute('x'), ring.getAttribute('y'), ring.getAttribute('width'), ring.getAttribute('height')])).toEqual([['10', '20', '80', '30']]);
  });

  it('colours the dot of an anchored arrow, so it reads as the origin', () => {
    show([arrow('a>b', { anchored: true, source: { x: 0, y: 0, w: 4, h: 4 } }), arrow('b>c')]);

    const dots = [...document.querySelectorAll('[data-testid="flow-dot"]')];
    expect(dots.map((dot) => dot.classList.contains('anchored'))).toEqual([true, false]);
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

  it('lists the links behind an arrow while it is active, each with the page it goes to', () => {
    const one = arrow('/>/pricing', { count: 2, links: [{ label: 'Pricing', source: null }, { label: 'a src/Hero.svelte:9', source: null }] });
    show([one], { active: one });

    const lines = [...document.querySelectorAll('[data-testid="flow-link"]')].map((el) => el.textContent);
    expect(lines).toEqual(['Pricing → /pricing', 'a src/Hero.svelte:9 → /pricing']);
  });

  it('lists nothing while the arrow is not active', () => {
    show([arrow('/>/pricing', { links: [{ label: 'Pricing', source: null }] })]);

    expect(document.querySelector('[data-testid="flow-link"]')).toBeNull();
  });

  it('folds a long list into a count of the rest', () => {
    const many = arrow('/>/a', { links: Array.from({ length: 12 }, (_, i) => ({ label: `L${i}`, source: null })) });
    show([many], { active: many });

    const lines = [...document.querySelectorAll('[data-testid="flow-link"]')].map((el) => el.textContent);
    expect(lines).toHaveLength(9);
    expect(lines[8]).toBe('+4 more');
  });

  it('outlines the element of every link of the active arrow', () => {
    const one = arrow('/>/a', { source: { x: 1, y: 2, w: 30, h: 10 }, links: [{ label: 'a', source: { x: 1, y: 2, w: 30, h: 10 } }, { label: 'b', source: { x: 50, y: 60, w: 20, h: 10 } }] });
    show([one], { active: one });

    expect(document.querySelectorAll('[data-testid="flow-source"]')).toHaveLength(2);
  });

  it('reports the arrow when the pointer is over its line or its count', () => {
    const onhover = vi.fn();
    const one = arrow('/>/a', { count: 3 });
    show([one], { onhover });

    document.querySelector('[data-testid="flow-hit"]')!.dispatchEvent(new MouseEvent('mouseenter'));
    document.querySelector('[data-testid="flow-count"]')!.dispatchEvent(new MouseEvent('mouseenter'));

    expect(onhover.mock.calls).toEqual([[one], [one]]);
  });
});
