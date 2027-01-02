// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { expect, it } from 'vitest';
import FlowsTab from './FlowsTab.svelte';

it('opens on journeys, with no switch while only one view is ready', () => {
  const tab = mount(FlowsTab, { target: document.body });
  flushSync();

  expect(document.querySelectorAll('[data-testid=flows-view]')).toHaveLength(0);
  expect(document.querySelector('[data-testid=flows-tab] .body')!.childElementCount).toBeGreaterThan(0);

  unmount(tab);
});
