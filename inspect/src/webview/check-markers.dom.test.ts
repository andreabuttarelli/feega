import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import CheckMarkers from './CheckMarkers.svelte';
import { siteChecksState } from './site-checks.svelte';

const RECHECKS = 10;
const RECHECK_WAIT_MS = 700;
let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  vi.useRealTimers();
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

it('asks a page once when its width never matches the frame', () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div data-testid="pages-canvas"><div data-key="/::desktop"><iframe></iframe></div></div><main></main>';
  const checks = siteChecksState();
  const report = { path: '/', viewport: { w: 720, h: 450 }, errors: [], links: [], overflow: { page: null, elements: [] }, clipped: [] };
  const asked = vi.fn(() => checks.heard('/::desktop', '/', { ...report }));
  document.querySelector('iframe')!.contentWindow!.postMessage = asked as never;
  checks.heard('/::desktop', '/', report);

  mounted = mount(CheckMarkers, { target: document.querySelector('main')!, props: { frames: [{ key: '/::desktop', route: '/', x: 0, y: 0, width: 1440, height: 900 }], fileOf: () => null, onask: vi.fn(), checks } as never });
  for (let turn = 0; turn < RECHECKS; turn += 1) {
    flushSync();
    vi.advanceTimersByTime(RECHECK_WAIT_MS);
  }

  expect(asked).toHaveBeenCalledTimes(1);
});
