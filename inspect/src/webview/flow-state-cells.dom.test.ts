// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { buildFlowMap } from '../flow-map/build';
import { memoryFiles } from '../flow-map/files';
import { cellOf, NORMAL } from './flow-state-cells';
import { adoptFlowMap, flowMapView } from './flow-map-state.svelte';

it('asks for a picture with a job the page can receive', () => {
  adoptFlowMap(buildFlowMap({ project: 'p', files: memoryFiles({ 'package.json': '{"dependencies":{"next":"15.0.0"}}', 'app/page.tsx': 'export default function P() { return <p />; }' }) }));
  const { job } = cellOf(flowMapView.map!.screens[0], NORMAL, { target: '/', signedIn: false, order: 0, failed: () => false });

  expect(() => structuredClone(job)).not.toThrow();
});
