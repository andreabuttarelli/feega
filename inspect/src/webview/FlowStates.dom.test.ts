// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import { buildFlowMap } from '../flow-map/build';
import { memoryFiles } from '../flow-map/files';
import FlowStates from './FlowStates.svelte';
import { adoptFlowMap, flowMapHooks } from './flow-map-state.svelte';

const pages = { 'package.json': '{"dependencies":{"next":"15.0.0"}}', 'app/page.tsx': 'export default function P() { return <p />; }' };

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

it('does not say drawing for a page nobody looks at', () => {
  vi.stubGlobal('IntersectionObserver', class { observe = () => undefined; disconnect = () => undefined; });
  flowMapHooks.capture = () => new Promise(() => undefined);
  adoptFlowMap(buildFlowMap({ project: 'p', files: memoryFiles(pages) }));
  const view = mount(FlowStates, { target: document.body });
  flushSync();

  expect(document.body.textContent).not.toContain('drawing…');

  unmount(view);
});
