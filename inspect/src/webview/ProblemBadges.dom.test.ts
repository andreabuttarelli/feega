import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProblemBadges from './ProblemBadges.svelte';
import { liveProps } from './test-props.svelte';
import { Origin, type ProblemPin } from './problem-pins';
import { Severity } from './site-issues';

let mounted: ReturnType<typeof mount> | null = null;

const CLOSE_WAIT_MS = 400;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(CARD_WIDTH_PX);
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(CARD_HEIGHT_PX);
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const pin: ProblemPin = { id: 'a', source: { file: 'src/Nav.svelte', line: 3, col: 1 }, severity: Severity.Warning, problems: [{ id: 'p', origin: Origin.Check, severity: Severity.Warning, from: 'Checks', label: 'Link', text: 'Broken link', src: null }] };

const CARD_WIDTH_PX = 230;
const CARD_HEIGHT_PX = 95;

function sized(el: HTMLElement, box: Partial<DOMRect>) {
  el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}), ...box }) as DOMRect;
}

function show(area: HTMLElement | null = null, pins: ProblemPin[] = [pin]) {
  const overlay = document.body.appendChild(document.createElement('div'));
  const picked = vi.fn();
  overlay.addEventListener('click', picked);
  overlay.addEventListener('pointerdown', picked);
  const handlers = { onact: vi.fn(), onselect: vi.fn(), onopen: vi.fn() };
  mounted = mount(ProblemBadges, { target: overlay, props: { pins, area, rects: { a: { x: 10, y: 10, width: 40, height: 20 }, b: { x: 80, y: 10, width: 40, height: 20 } }, scale: 1, ...handlers } });
  flushSync();

  return { overlay, picked, ...handlers };
}

const drift = { scope: 'colour', token: '--sx-accent', at: { file: 'src/Nav.svelte', line: 3, col: 1 } } as NonNullable<ProblemPin['problems'][number]['drift']>;
const unlinked: ProblemPin['problems'][number] = { id: 'u', origin: Origin.Drift, severity: Severity.Warning, from: 'Design system', label: 'Unlinked colour', text: '#ff5100 should be var(--sx-accent)', src: null, drift };

const dot = () => document.querySelector<HTMLElement>('[data-testid=problem-badge]')!;
const card = () => document.querySelector<HTMLElement>('[data-testid=problem-card]');
const fire = (el: Element, type: string) => (el.dispatchEvent(new MouseEvent(type, { bubbles: type !== 'pointerenter' && type !== 'pointerleave' })), flushSync());

describe('the problem card', () => {
  it('opens on the badge and lives outside the overlay so the page cannot clip it', () => {
    const { overlay } = show();

    expect(card()).toBeNull();
    fire(dot(), 'pointerenter');

    expect(card()).not.toBeNull();
    expect(overlay.contains(card())).toBe(false);
    expect(card()!.parentElement).toBe(document.body);
  });

  it('stays open while the pointer moves from the badge into the card', () => {
    show();
    fire(dot(), 'pointerenter');
    fire(dot(), 'pointerleave');
    fire(card()!, 'pointerenter');
    vi.advanceTimersByTime(CLOSE_WAIT_MS);
    flushSync();

    expect(card()).not.toBeNull();
  });

  it('closes once the pointer has left both', () => {
    show();
    fire(dot(), 'pointerenter');
    fire(dot(), 'pointerleave');
    vi.advanceTimersByTime(CLOSE_WAIT_MS);
    flushSync();

    expect(card()).toBeNull();
  });

  it('a click on its button acts and never reaches the page overlay', () => {
    const { overlay, picked, onact, onselect } = show();
    fire(dot(), 'pointerenter');
    picked.mockClear();

    const button = card()!.querySelector<HTMLElement>('[data-testid=problem-agent]')!;
    button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    button.click();

    expect(onact).toHaveBeenCalledWith(pin.problems[0], 'agent');
    expect(onselect).not.toHaveBeenCalled();
    expect(picked).not.toHaveBeenCalled();
    expect(overlay.contains(button)).toBe(false);
  });

  it('shows the normal cursor, and a pointer on buttons, not the design crosshair', () => {
    show();
    fire(dot(), 'pointerenter');

    expect(card()!.style.cursor).toBe('default');
    expect(card()!.querySelector<HTMLElement>('button')!.style.cursor).toBe('pointer');
  });

  it('keeps the card inside the viewport', () => {
    show();
    fire(dot(), 'pointerenter');
    const { left, top } = card()!.style;

    expect(parseFloat(left)).toBeGreaterThanOrEqual(8);
    expect(parseFloat(top)).toBeGreaterThanOrEqual(8);
  });

  it('offers Ignore on the card', () => {
    const { onact } = show();
    fire(dot(), 'pointerenter');
    card()!.querySelector<HTMLElement>('[data-testid=problem-ignore]')!.click();

    expect(onact).toHaveBeenCalledWith(pin.problems[0], 'ignore');
  });

  it('stays inside the canvas, so the right bar never covers it', () => {
    const area = document.body.appendChild(document.createElement('div'));
    sized(area, { left: 100, top: 50, width: 500, height: 400, right: 600, bottom: 450 });
    show(area);
    sized(dot().querySelector('button')!, { left: 580, top: 100, width: 18, height: 18 });
    fire(dot(), 'pointerenter');
    const left = parseFloat(card()!.style.left);

    expect(left + CARD_WIDTH_PX).toBeLessThanOrEqual(600 - 8);
  });

  it('opens one card at a time', () => {
    const second: ProblemPin = { ...pin, id: 'b', problems: [{ ...pin.problems[0], id: 'q', text: 'Other problem' }] };
    show(null, [pin, second]);
    const [first, next] = [...document.querySelectorAll<HTMLElement>('[data-testid=problem-badge]')];
    fire(first, 'pointerenter');
    fire(first, 'pointerleave');
    fire(next, 'pointerenter');

    expect(document.querySelectorAll('[data-testid=problem-card]')).toHaveLength(1);
    expect(card()!.textContent).toContain('Other problem');
  });

  it('keeps the source line inside the card box, which is the one that has the background', () => {
    show();
    fire(dot(), 'pointerenter');
    const rule = (name: string) => readFileSync(resolve(process.cwd(), 'inspect/src/webview/ProblemBadges.svelte'), 'utf8').match(new RegExp(`\\n  ${name} \\{[^}]*\\}`))?.[0] ?? '';

    expect(card()!.querySelector('[data-testid=problem-path]')?.textContent).toContain('src/Nav.svelte:3');
    expect(rule('.card')).toContain('background');
    expect(rule('.card-body')).not.toContain('background');
  });

  it('shows the level chip of the rule, with its score', () => {
    show(null, [{ ...pin, problems: [unlinked] }]);
    fire(dot(), 'pointerenter');
    const chip = card()!.querySelector<HTMLElement>('[data-testid=problem-level]')!;

    expect(chip.dataset.level).toBe('low');
    expect(chip.textContent).toContain('Low');
    expect(card()!.querySelectorAll('[data-testid=problem-score] i.on')).toHaveLength(1);
  });

  it('shows High for an error', () => {
    show(null, [{ ...pin, problems: [{ ...pin.problems[0], severity: Severity.Error }] }]);
    fire(dot(), 'pointerenter');

    expect(card()!.querySelector<HTMLElement>('[data-testid=problem-level]')!.dataset.level).toBe('high');
  });

  it('puts the direct fix first as primary, the agent second, Ignore last as tertiary', () => {
    show(null, [{ ...pin, problems: [unlinked] }]);
    fire(dot(), 'pointerenter');
    const buttons = [...card()!.querySelectorAll<HTMLElement>('[data-testid=problem-item] button')];

    expect(buttons.map((b) => b.dataset.role)).toEqual(['primary', 'secondary', 'tertiary']);
    expect(buttons.map((b) => b.dataset.testid ?? b.getAttribute('data-testid'))).toEqual(['problem-link', 'problem-agent', 'problem-ignore']);
    expect(buttons[0].classList.contains('primary')).toBe(true);
  });

  it('makes the agent the primary button when there is no direct fix', () => {
    show();
    fire(dot(), 'pointerenter');
    const agent = card()!.querySelector<HTMLElement>('[data-testid=problem-agent]')!;

    expect(agent.dataset.role).toBe('primary');
    expect(card()!.querySelectorAll('[data-role=secondary]')).toHaveLength(0);
  });

  it('opens the file from the path', () => {
    const onopen = vi.fn();
    const overlay = document.body.appendChild(document.createElement('div'));
    mounted = mount(ProblemBadges, { target: overlay, props: { pins: [pin], area: null, rects: { a: { x: 10, y: 10, width: 40, height: 20 } }, scale: 1, onact: vi.fn(), onselect: vi.fn(), onopen } });
    flushSync();
    fire(dot(), 'pointerenter');
    card()!.querySelector<HTMLElement>('[data-testid=problem-path]')!.click();

    expect(onopen).toHaveBeenCalledWith(pin.source);
  });

  it('gives every problem of a multi-problem card its own level chip and buttons', () => {
    show(null, [{ ...pin, problems: [pin.problems[0], unlinked] }]);
    fire(dot(), 'pointerenter');

    expect(card()!.querySelectorAll('[data-testid=problem-level]')).toHaveLength(2);
    expect(card()!.querySelectorAll('[data-testid=problem-item] [data-role=primary]')).toHaveLength(2);
    expect(card()!.querySelectorAll('[data-testid=problem-path]')).toHaveLength(1);
  });

  describe('follows its anchor', () => {
    const AREA = { left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800 };
    const watchers: Array<() => void> = [];

    class FakeObserver {
      constructor(private readonly callback: () => void) {
        watchers.push(callback);
      }
      observe() {}
      unobserve() {}
      disconnect() {
        watchers.splice(watchers.indexOf(this.callback), 1);
      }
    }

    function live() {
      globalThis.ResizeObserver = FakeObserver as never;
      const area = document.body.appendChild(document.createElement('div'));
      sized(area, AREA);
      const overlay = document.body.appendChild(document.createElement('div'));
      const props = liveProps({ pins: [pin], area, rects: { a: { x: 10, y: 10, width: 40, height: 20 } } as Record<string, { x: number; y: number; width: number; height: number } | null>, scale: 1, viewKey: '/', onact: vi.fn(), onselect: vi.fn(), onopen: vi.fn() });
      mounted = mount(ProblemBadges, { target: overlay, props });
      flushSync();
      const button = dot().querySelector('button')!;
      const moveTo = (top: number) => (sized(button, { left: 100, top, width: 18, height: 18 }), (props.rects = { a: { x: 10, y: top - 10, width: 40, height: 20 } }), flushSync());
      moveTo(100);
      fire(dot(), 'pointerenter');

      return { props, moveTo, topOf: () => parseFloat(card()!.style.top) };
    }

    it('moves with the badge when the page scrolls', () => {
      const { moveTo, topOf } = live();
      const before = topOf();
      moveTo(300);

      expect(topOf()).toBe(before + 200);
    });

    it('closes once the badge has scrolled out of the canvas', () => {
      const { moveTo } = live();
      moveTo(-200);

      expect(card()).toBeNull();
    });

    it('closes when the element is no longer tracked', () => {
      const { props } = live();
      props.rects = { a: null };
      flushSync();

      expect(card()).toBeNull();
    });

    it('stays open while the pointer is on the card and the badge is visible', () => {
      const { moveTo } = live();
      fire(dot(), 'pointerleave');
      fire(card()!, 'pointerenter');
      moveTo(200);
      vi.advanceTimersByTime(CLOSE_WAIT_MS);
      flushSync();

      expect(card()).not.toBeNull();
    });

    it('closes on navigation', () => {
      const { props } = live();
      props.viewKey = '/pricing';
      flushSync();

      expect(card()).toBeNull();
    });

    it('closes on zoom', () => {
      const { props } = live();
      props.scale = 0.5;
      flushSync();

      expect(card()).toBeNull();
    });

    it('flips above when the card grows taller than the room below', () => {
      const { moveTo, topOf } = live();
      moveTo(500);
      const below = topOf();
      vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(300);
      watchers.forEach((notify) => notify());
      flushSync();

      expect(topOf()).toBeLessThan(below);
    });
  });
});
