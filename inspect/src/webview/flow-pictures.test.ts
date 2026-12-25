import { expect, it } from 'vitest';
import { StepKind } from '../host/flow-record';
import { pictureFiller } from './flow-pictures';

it('never counts an API or MCP step as a missing picture', () => {
  const steps = [{ url: '/', kind: StepKind.Api, label: 'List', src: null, box: null, image: '' }];
  const flows = [{ flow: { name: 'a', slug: 'a', start: '/', viewport: { w: 1280, h: 800 }, steps }, images: {} }];

  expect(pictureFiller({ flows: () => flows, replay: async () => ({ failure: null, error: null }), ready: () => true }).missing()).toBe(0);
});
