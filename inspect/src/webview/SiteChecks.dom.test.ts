import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRIDGE_READY, CHECK, CHECKED } from '../messages';
import { siteChecksState } from './site-checks.svelte';
import SiteChecks from './SiteChecks.svelte';
import { ASK_DELAY_MS } from './site-driver';
import { PROBE } from './site-probe';
import { liveProps } from './test-props.svelte';
import type { CheckReport } from './site-issues';

const ORIGIN = 'http://localhost:5173';
const BASE = `${ORIGIN}/`;
const row = (route: string) => ({ route }) as never;
const crash = { kind: 'exception', message: 'boom', count: 1, src: null };
const report = (extra: Partial<CheckReport> = {}): CheckReport => ({ path: '/', viewport: { w: 1280, h: 800 }, errors: [], links: [], overflow: { page: null, elements: [] }, clipped: [], ...extra });

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function withAttribute(element: HTMLElement, name: string, value: string) {
  element.setAttribute(name, value);

  return element;
}

function card(key: string) {
  const canvas = document.querySelector('[data-testid=pages-canvas]') ?? document.body.appendChild(withAttribute(document.createElement('div'), 'data-testid', 'pages-canvas'));
  const holder = canvas.appendChild(withAttribute(document.createElement('div'), 'data-key', key));
  const frame = holder.appendChild(document.createElement('iframe'));
  frame.contentWindow!.postMessage = vi.fn();

  return frame.contentWindow!;
}

function show(props: Partial<{ pages: { route: string; target: string | null }[]; changed: { files: string[] } | null; moving: boolean }> = {}) {
  const checks = siteChecksState();
  mounted = mount(SiteChecks, { target: document.body, props: { pages: [], base: BASE, changed: null, moving: true, checks, ...props } });
  flushSync();

  return checks;
}

const say = (source: Window, data: Record<string, unknown>, origin = ORIGIN) => {
  window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
  flushSync();
};

describe('SiteChecks: the cards of the canvas', () => {
  it('asks a card for its report a moment after its bridge is ready', () => {
    show();
    const win = card('/pricing::desktop');
    say(win, { type: BRIDGE_READY });
    vi.advanceTimersByTime(ASK_DELAY_MS);

    expect(win.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: CHECK }), '*');
  });

  it('keeps what a card reports under its page', () => {
    const checks = show();
    say(card('/pricing::phone'), { type: CHECKED, report: report({ viewport: { w: 390, h: 844 }, errors: [crash] }) });

    expect(checks.problems([row('/pricing')])[0]).toMatchObject({ checked: true, count: 1 });
  });

  it('does not listen to the cards of a state or a branch of a page', () => {
    const checks = show();
    say(card('/pricing::state:error'), { type: CHECKED, report: report({ errors: [crash] }) });
    say(card('/pricing::branch:b1'), { type: CHECKED, report: report({ errors: [crash] }) });

    expect(checks.problems([row('/pricing')])[0].checked).toBe(false);
  });

  it('does not listen to a frame that is not a card, or to a page that is not local', () => {
    const checks = show();
    const stranger = document.body.appendChild(document.createElement('iframe')).contentWindow!;
    say(stranger, { type: CHECKED, report: report({ errors: [crash] }) });
    say(card('/pricing::desktop'), { type: CHECKED, report: report({ errors: [crash] }) }, 'https://example.com');

    expect(checks.problems([row('/pricing')])[0].checked).toBe(false);
  });
});

const PRICING = [{ route: '/pricing', target: '/pricing' }];

function showLive(extra: Record<string, unknown> = {}) {
  const checks = siteChecksState();
  const props = liveProps({ pages: PRICING, base: BASE, changed: null as { files: string[] } | null, moving: true, checks, ...extra });
  mounted = mount(SiteChecks, { target: document.body, props });
  flushSync();

  return { checks, props };
}

describe('SiteChecks: an edit', () => {
  it('marks the page the edit touched and forgets what it knew of it', () => {
    const { checks, props } = showLive();
    say(card('/pricing::desktop'), { type: CHECKED, report: report({ errors: [crash] }) });
    props.changed = { files: ['src/routes/pricing/+page.svelte'] };
    flushSync();

    expect(checks.problems([row('/pricing')])[0]).toMatchObject({ checked: false, changed: true, count: 0 });
  });

  it('asks the card of that page to look again, forgetting the errors it saw', () => {
    const { props } = showLive();
    const win = card('/pricing::desktop');
    props.changed = { files: ['src/routes/pricing/+page.svelte'] };
    flushSync();
    vi.advanceTimersByTime(ASK_DELAY_MS);

    expect(win.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: CHECK, fresh: true }), '*');
  });

  it('leaves the other pages alone', () => {
    const { checks, props } = showLive({ pages: [...PRICING, { route: '/about', target: '/about' }] });
    const about = card('/about::phone');
    say(about, { type: CHECKED, report: report({ viewport: { w: 390, h: 844 }, errors: [crash] }) });
    props.changed = { files: ['src/routes/pricing/+page.svelte'] };
    flushSync();
    vi.advanceTimersByTime(ASK_DELAY_MS);

    expect(checks.problems([row('/about')])[0].checked).toBe(true);
    expect(about.postMessage).not.toHaveBeenCalled();
  });

  it('ignores a change that was there before it was shown', () => {
    const { checks } = showLive({ changed: { files: ['src/routes/pricing/+page.svelte'] } });

    expect(checks.problems([row('/pricing')])[0].changed).toBe(false);
  });
});

describe('SiteChecks: the phone probe', () => {
  const probe = () => document.querySelector<HTMLIFrameElement>('[data-testid="site-probe"]');
  const probes = () => [...document.querySelectorAll<HTMLIFrameElement>('[data-testid="site-probe"]')];
  const ROUTES = ['/a', '/b', '/c', '/d', '/e'].map((route) => ({ route, target: route }));
  const phone = (extra: Partial<CheckReport> = {}) => report({ viewport: { w: 390, h: 844 }, ...extra });

  it('loads a page without a phone report in a hidden phone-sized frame', () => {
    showLive({ moving: false });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();

    expect(probe()?.getAttribute('src')).toBe(`${ORIGIN}/pricing`);
    expect(probe()?.style.width).toBe(`${PROBE.width}px`);
  });

  it('still loads the page while the canvas keeps handing over a fresh list of the same pages', () => {
    const { props } = showLive({ moving: false });
    for (let step = 0; step < 10; step++) {
      props.pages = PRICING.map((page) => ({ ...page }));
      flushSync();
      vi.advanceTimersByTime(PROBE.gapMs / 2);
    }
    flushSync();

    expect(probe()?.getAttribute('src')).toBe(`${ORIGIN}/pricing`);
  });

  it('waits while the canvas moves', () => {
    showLive({ moving: true });
    vi.advanceTimersByTime(PROBE.gapMs * 3);
    flushSync();

    expect(probe()).toBeNull();
  });

  it('waits while the person touches the editor, and drops what was loading', () => {
    showLive({ moving: false });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();
    expect(probe()).not.toBeNull();

    window.dispatchEvent(new WheelEvent('wheel'));
    flushSync();
    expect(probe()).toBeNull();

    vi.advanceTimersByTime(PROBE.idleMs - 1);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    vi.advanceTimersByTime(PROBE.idleMs - 1);
    flushSync();
    expect(probe()).toBeNull();

    vi.advanceTimersByTime(PROBE.idleMs);
    flushSync();
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();
    expect(probe()?.getAttribute('src')).toBe(`${ORIGIN}/pricing`);
  });

  it('does not load a page a phone card already checked', () => {
    showLive({ moving: false });
    say(card('/pricing::phone'), { type: CHECKED, report: report({ viewport: { w: 390, h: 844 } }) });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();

    expect(probe()).toBeNull();
  });

  it('does not load a page that cannot be opened', () => {
    showLive({ moving: false, pages: [{ route: '/blog/[slug]', target: null }] });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();

    expect(probe()).toBeNull();
  });

  it('keeps what the probe reports, and is gone once the page is settled', () => {
    const { checks } = showLive({ moving: false });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();
    say(probe()!.contentWindow!, { type: CHECKED, report: report({ viewport: { w: 390, h: 844 }, errors: [crash] }) });

    expect(checks.problems([row('/pricing')])[0]).toMatchObject({ checked: true, count: 1 });
    expect(probe()).toBeNull();
  });

  it('gives up on a page that never answers, and does not try it again', () => {
    showLive({ moving: false });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();
    vi.advanceTimersByTime(PROBE.timeoutMs);
    flushSync();
    vi.advanceTimersByTime(PROBE.gapMs * 3);
    flushSync();

    expect(probe()).toBeNull();
  });

  it('loads a few pages at once, never more than the limit', () => {
    showLive({ moving: false, pages: ROUTES });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();

    expect(probes().map((frame) => frame.getAttribute('src'))).toEqual([`${ORIGIN}/a`, `${ORIGIN}/b`, `${ORIGIN}/c`].slice(0, PROBE.concurrency));
  });

  it('counts a page the moment it answers, while the others are still loading', () => {
    const { checks } = showLive({ moving: false, pages: ROUTES });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();
    say(probes()[1].contentWindow!, { type: CHECKED, report: phone({ errors: [crash] }) });

    expect(checks.problems(ROUTES.map((page) => row(page.route))).filter((page) => page.checked).map((page) => page.route)).toEqual(['/b']);
    expect(probes().length).toBeGreaterThan(0);
  });

  it('starts the next page as soon as one is done', () => {
    showLive({ moving: false, pages: ROUTES });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();
    say(probes()[0].contentWindow!, { type: CHECKED, report: phone() });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();

    expect(probes().map((frame) => frame.getAttribute('src'))).toContain(`${ORIGIN}/d`);
  });

  it('opens the page shown in the preview first', () => {
    showLive({ moving: false, pages: ROUTES, current: '/c' });
    vi.advanceTimersByTime(PROBE.gapMs);
    flushSync();

    expect(probes()[0].getAttribute('src')).toBe(`${ORIGIN}/c`);
  });
});
