import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RecordedFlows from './RecordedFlows.svelte';
import { layoutRecorded } from './recorded-layout';
import { StepKind, type LoadedFlow } from '../host/flow-record';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const flow = (slug: string, name: string): LoadedFlow => ({ flow: { name, slug, start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: 'Click', src: null, box: null, image: `${slug}.webp` }] }, images: {} });

const buttons = (replaying: string | null) => {
  const { cards, rows } = layoutRecorded([flow('a', 'Order'), flow('b', 'Reserve')], { x: 0, y: 0 }, {}, {});
  mounted = mount(RecordedFlows, { target: document.body, props: { cards, rows, replaying, onopen: vi.fn(), onreplay: vi.fn(), onsignin: vi.fn() } });
  flushSync();

  return [...document.querySelectorAll<HTMLButtonElement>('[data-testid=flow-replay]')].map((button) => [button.textContent, button.disabled]);
};

describe('checking a flow again', () => {
  it('says which check the others wait for', () => {
    expect(buttons('a')).toEqual([['Checking…', true], ['Waiting for Order', true]]);
  });

  it('offers every flow when none is being checked', () => {
    expect(buttons(null)).toEqual([['Check again', false], ['Check again', false]]);
  });
});
