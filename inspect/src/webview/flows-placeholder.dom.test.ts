import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PagesCanvas from './PagesCanvas.svelte';
import { ExampleKind } from './pages';
import { StepKind, type LoadedFlow } from '../host/flow-record';
import { DeviceMode, deviceChoice } from './flow-devices.svelte';

class FakeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = FakeObserver as never;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  deviceChoice.chosen = null;
});

const flowOf = (name: string, w = 1280): LoadedFlow => ({ flow: { name, slug: name.toLowerCase(), start: '/', viewport: { w, h: 800 }, steps: [1, 2].map((n) => ({ url: `/s${n}`, kind: StepKind.Click, label: `Step ${n}`, src: null, box: null, image: `${name}/0${n}.webp` })) }, images: {} });

const show = (extra: Record<string, unknown> = {}) => {
  const rows = [{ route: '/', dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] }];
  mounted = mount(PagesCanvas, { target: document.body, props: { rows, base: 'http://127.0.0.1:9', onopen: vi.fn(), onadd: vi.fn(), oncomment: vi.fn(), onclose: vi.fn(), changed: null, ...extra } as never });
  flushSync();
};

const placeholder = () => document.querySelector<HTMLElement>('[data-testid=flows-placeholder]');
const placeholderNames = () => [...(placeholder()?.querySelectorAll('[data-testid=flow-row]') ?? [])].map((row) => [...row.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join('').trim());

describe('the placeholder flows of an empty Flows canvas', () => {
  it('draws no example flows behind the empty state', () => {
    show();

    expect(placeholder()).toBeNull();
    expect(document.querySelector('[data-testid=flows-empty]')).not.toBeNull();
  });

  it('draws the example flows while the agent looks', () => {
    show({ analyzing: true });

    expect(placeholderNames()).toEqual(['Sign up', 'Checkout', 'Onboarding', 'Settings', 'Search']);
    expect(document.querySelector('[data-testid=flows-empty]')).toBeNull();
  });

  it('draws the steps with the real flow cards and arrows', () => {
    show({ analyzing: true });

    expect(placeholder()!.querySelectorAll('[data-testid=flow-snap]').length).toBe(17);
    expect(document.querySelectorAll('[data-testid=flow-arrow]').length).toBe(12);
  });

  it('is inert: no buttons, no pictures, no text beyond labels', () => {
    show({ analyzing: true });

    expect(placeholder()!.hasAttribute('inert')).toBe(true);
    expect(placeholder()!.querySelectorAll('button, img, input').length).toBe(0);
    expect(placeholder()!.textContent).not.toContain('Needs picture');
  });

  it('is gone when flows exist', () => {
    show({ flows: [flowOf('Login')] });

    expect(placeholder()).toBeNull();
    expect(document.querySelector('[data-testid=flows-empty]')).toBeNull();
  });

  it('shows the empty state on a device that has no flows', () => {
    deviceChoice.chosen = DeviceMode.Desktop;
    show({ flows: [flowOf('Mobile login', 390)] });

    expect(placeholder()).toBeNull();
    expect(document.querySelector('[data-testid=flows-empty]')).not.toBeNull();
  });

  it('gives way to each flow the agent has finished while it analyzes', () => {
    show({ flows: [flowOf('Login'), flowOf('Pay')], analyzing: true });

    expect(placeholderNames()).toEqual(['Onboarding', 'Settings', 'Search']);
    expect(document.querySelector('[data-testid=flows-empty]')).toBeNull();
  });

  it('shows a flow whose steps are not all pictured yet', () => {
    show({ flows: [flowOf('Login')], analyzing: true });

    expect(document.querySelectorAll('[data-testid=flow-row]').length).toBeGreaterThan(1);
  });
});
