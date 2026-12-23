import { describe, expect, it } from 'vitest';
import { DASHBOARD_REQUEST, NOCTURNE_REQUEST } from './fixtures';
import { SampleShape } from './model';
import { looksFor } from './scripted';

const SHAPES: [string, SampleShape][] = [
  [NOCTURNE_REQUEST, SampleShape.Page],
  [DASHBOARD_REQUEST, SampleShape.Dashboard],
  ['a planner app for my week', SampleShape.App],
  ['a shop for my ceramics studio', SampleShape.Shop]
];

describe('sample shape follows the request', () => {
  it.each(SHAPES)('%s', (request, shape) => {
    for (const look of looksFor(request, 0)) {
      expect(look.shape).toBe(shape);
    }
  });

  it('gives every dashboard look a chart and a table', () => {
    for (const look of looksFor(DASHBOARD_REQUEST, 0)) {
      expect(look.dash?.bars.length).toBeGreaterThan(0);
      expect(look.dash?.rows.length).toBeGreaterThan(0);
    }
  });
});
