import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import FlowMap from './FlowMap.svelte';
import type { FlowMapData } from '../flow-map/types';

class FakeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = FakeObserver as never;

const MAP = { project: 'site', framework: 'sveltekit', note: null, entries: [], screens: [], edges: [], recorded: [], layout: { width: 800, height: 600, placements: [], arrows: [], columns: [] } } as unknown as FlowMapData;

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 1600 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 1000 });
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the flow map heading', () => {
  it('stays on screen when the map is panned, outside the moving world', () => {
    mounted = mount(FlowMap, { target: document.body, props: { map: MAP, snaps: {}, onopen: () => undefined, onask: () => undefined } });
    flushSync();

    expect(document.querySelector('[data-testid=flow-map] > h1')?.textContent).toBe('site');
    expect(document.querySelector('.world h1')).toBeNull();
  });
});
