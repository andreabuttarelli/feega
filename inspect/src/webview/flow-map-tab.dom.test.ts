// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ToHost, type HostMessage } from '../messages';

const sent = vi.hoisted(() => [] as unknown[]);
vi.mock('./host', async (real) => ({ ...(await real<typeof import('./host')>()), toHost: (message: unknown) => void sent.push(message) }));
vi.mock('./FlowMap.svelte', () => ({ default: () => ({}) }));

import FlowMapTab from './FlowMapTab.svelte';
import { sessionSnaps } from './canvas-session';
import { adoptFlowMap, flowMapHooks, flowMapView } from './flow-map-state.svelte';
import type { FlowMapData } from '../flow-map/types';

const PICTURE = { url: 'data:image/png;base64,home', height: 900, capped: false };
const screen = { route: '/', title: 'home', folder: '', file: 'src/routes/+page.svelte', dynamic: false, states: [], moreStates: 0, marks: [], depth: 0, sources: ['src/routes/+page.svelte'], gated: false, cards: [] };
const map = { entries: [], screens: [screen], edges: [], layout: { width: 400, height: 400, placements: [{ id: '/', box: { x: 0, y: 0, w: 100, h: 100 } }], lines: [], columns: [] } } as unknown as FlowMapData;

const capture = vi.fn(async () => ({ ...PICTURE }));

async function open() {
  const tab = mount(FlowMapTab, { target: document.body });
  flushSync();
  await new Promise((done) => setTimeout(done, 20));

  return () => unmount(tab);
}

beforeEach(() => {
  sent.length = 0;
  sessionSnaps.clear();
  capture.mockClear();
  flowMapHooks.capture = capture;
  flowMapView.sign = null;
  adoptFlowMap(map);
});

afterEach(() => document.body.replaceChildren());

const saved = () => (sent as HostMessage[]).flatMap((message) => (message.kind === ToHost.FlowsCacheSave ? message.entries : []));

it('takes a page picture once, however often the map is opened', async () => {
  await (await open())();
  await (await open())();

  expect(capture).toHaveBeenCalledTimes(1);
});

it('keeps the pictures of a signed in app when the map is opened again', async () => {
  flowMapView.sign = { installed: [], synced: true, bounced: [], revision: 1 } as unknown as typeof flowMapView.sign;
  await (await open())();
  await (await open())();

  expect(capture).toHaveBeenCalledTimes(1);
});

it('takes a page again after it only showed the login', async () => {
  await (await open())();
  flowMapView.sign = { installed: [], synced: true, bounced: ['/'], revision: 1 } as unknown as typeof flowMapView.sign;
  await (await open())();
  flowMapView.sign = { installed: [], synced: true, bounced: [], revision: 2 } as unknown as typeof flowMapView.sign;
  await (await open())();

  expect(capture).toHaveBeenCalledTimes(2);
});

it('saves a page picture for the next start', async () => {
  await (await open())();

  expect(saved().map(({ key, target, files }) => ({ key, target, files }))).toEqual([{ key: 'map::/', target: '/', files: ['src/routes/+page.svelte'] }]);
});
