import { describe, expect, it } from 'vitest';
import { SWARM_ZOOM, cameraFor, trackView } from './swarm-camera';

const viewport = { w: 1600, h: 900 };

describe('cameraFor', () => {
  it('centres the target at the swarm zoom', () => {
    const view = cameraFor({ scale: 0.2, x: 0, y: 0 }, viewport, { x: 2000, y: 1000 })!;

    expect(view.scale).toBe(SWARM_ZOOM);
    expect(2000 * view.scale + view.x).toBeCloseTo(800);
    expect(1000 * view.scale + view.y).toBeCloseTo(450);
  });

  it('stays still while the target is near the middle at the right zoom', () => {
    const view = { scale: SWARM_ZOOM, x: 0, y: 0 };

    expect(cameraFor(view, viewport, { x: 2000, y: 1125 })).toBeNull();
  });

  it('moves when the target drifts near the edge', () => {
    const view = { scale: SWARM_ZOOM, x: 0, y: 0 };

    expect(cameraFor(view, viewport, { x: 3900, y: 1125 })).not.toBeNull();
  });

  it('zooms in when the view is far from the swarm zoom', () => {
    expect(cameraFor({ scale: 1, x: -1200, y: -600 }, viewport, { x: 2000, y: 1125 })?.scale).toBe(SWARM_ZOOM);
  });
});

describe('trackView', () => {
  it('eases toward the target a little each frame, never jumping', () => {
    const start = { scale: SWARM_ZOOM, x: 0, y: 0 };
    const next = trackView(start, viewport, { x: 2000, y: 1000 });
    const goalX = 800 - 2000 * SWARM_ZOOM;

    expect(next.x).toBeLessThan(0);
    expect(next.x).toBeGreaterThan(goalX);
    expect(Math.abs(next.x - start.x)).toBeLessThan(Math.abs(goalX - start.x) * 0.2);
  });

  it('settles on the swarm zoom', () => {
    expect(trackView({ scale: 1, x: 0, y: 0 }, viewport, { x: 0, y: 0 }).scale).toBeLessThan(1);
  });
});

it('keeps the swarm zoom calm, between half and 60 percent', () => {
  expect(SWARM_ZOOM).toBeGreaterThanOrEqual(0.5);
  expect(SWARM_ZOOM).toBeLessThanOrEqual(0.6);
});
