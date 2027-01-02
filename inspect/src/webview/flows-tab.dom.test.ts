// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { expect, it } from 'vitest';
import FlowsTab from './FlowsTab.svelte';

it('offers only the views that are ready and opens on journeys', () => {
  const tab = mount(FlowsTab, { target: document.body });
  flushSync();

  const views = [...document.querySelectorAll<HTMLElement>('[data-testid=flows-view]')];
  expect(views.map((one) => one.dataset.view)).toEqual(['journeys']);
  expect(views[0].getAttribute('aria-pressed')).toBe('true');

  unmount(tab);
});
