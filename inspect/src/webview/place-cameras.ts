import { camera, template } from './camera-policy.svelte';
import type { CanvasView, Viewport } from './canvas-view';

type Box = { x: number; y: number; width: number; height: number };

const SEEN_PX = 40;

export const showsAny = (box: Box, { scale, x, y }: CanvasView, { w, h }: Viewport): boolean =>
  x + (box.x + box.width) * scale > SEEN_PX && x + box.x * scale < w - SEEN_PX && y + (box.y + box.height) * scale > SEEN_PX && y + box.y * scale < h - SEEN_PX;

export function placeCameras(from: Record<string, CanvasView> = {}) {
  let flows: CanvasView | null = null;
  let page: { route: string; view: CanvasView | null } | null = null;
  const byRoute = new Map<string, CanvasView>(Object.entries(from));

  return {
    saved: (): Record<string, CanvasView> => Object.fromEntries(byRoute),

    left(route: string | null, view: CanvasView | null) {
      if (route === null) {
        flows = view;
        return;
      }
      page = { route, view };
      view && byRoute.set(template.of(route), view);
    },

    entered(route: string | null, from: string | null): CanvasView | null {
      if (route === null) {
        return flows;
      }

      if (camera.steady) {
        return byRoute.get(template.of(route)) ?? null;
      }

      return from === null && page?.route === route ? page.view : null;
    }
  };
}

const ELSEWHERE = null;

let seed: Record<string, CanvasView> = {};
let kept = { base: '', cameras: placeCameras() };

export function seedCameras(from: Record<string, CanvasView>) {
  seed = from;
  kept = { base: '', cameras: placeCameras(seed) };
}

export const camerasSaved = (): Record<string, CanvasView> => ({ ...seed, ...kept.cameras.saved() });

export function camerasOf(base: string) {
  if (kept.base !== base) {
    kept = { base, cameras: placeCameras(seed) };
  }

  return { ...kept.cameras, reopened: (route: string | null) => kept.cameras.entered(route, ELSEWHERE) };
}
