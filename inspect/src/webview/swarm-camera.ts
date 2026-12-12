import { centreOf, type CanvasView, type Point, type Viewport } from './canvas-view';

export const SWARM_ZOOM = 0.55;
export const SWARM_GLIDE_MS = 1600;

const DEAD_ZONE = 0.3;
const ZOOM_SLACK = 0.12;

export function cameraFor(view: CanvasView, viewport: Viewport, target: Point, scale: number = SWARM_ZOOM): CanvasView | null {
  const screen = { x: target.x * view.scale + view.x, y: target.y * view.scale + view.y };
  const centre = centreOf(viewport);
  const inside = Math.abs(screen.x - centre.x) <= viewport.w * DEAD_ZONE && Math.abs(screen.y - centre.y) <= viewport.h * DEAD_ZONE;
  const sized = Math.abs(view.scale - scale) / scale <= ZOOM_SLACK;
  if (inside && sized) {
    return null;
  }

  return { scale, x: centre.x - target.x * scale, y: centre.y - target.y * scale };
}

const TRACK_EASE = 0.1;

export function trackView(view: CanvasView, viewport: Viewport, target: Point, scale: number = SWARM_ZOOM): CanvasView {
  const centre = centreOf(viewport);
  const goal = { scale, x: centre.x - target.x * scale, y: centre.y - target.y * scale };

  return { scale: view.scale + (goal.scale - view.scale) * TRACK_EASE, x: view.x + (goal.x - view.x) * TRACK_EASE, y: view.y + (goal.y - view.y) * TRACK_EASE };
}
