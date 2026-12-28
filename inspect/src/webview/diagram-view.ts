export type View = { x: number; y: number; scale: number };

export type Point = { x: number; y: number };

const MIN_SCALE = 0.1;
const MAX_SCALE = 8;
const MARGIN_PX = 24;
const SCALE_FALLBACK = 1;

const clamped = (scale: number): number => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

export function fitted(box: Pick<DOMRect, 'width' | 'height'>, svg: SVGSVGElement): View {
  const natural = svg.viewBox.baseVal.width ? { width: svg.viewBox.baseVal.width, height: svg.viewBox.baseVal.height } : svg.getBoundingClientRect();
  if (!natural.width || !natural.height) {
    return { x: 0, y: 0, scale: SCALE_FALLBACK };
  }
  const scale = clamped(Math.min((box.width - MARGIN_PX * 2) / natural.width, (box.height - MARGIN_PX * 2) / natural.height));

  return { scale, x: (box.width - natural.width * scale) / 2, y: (box.height - natural.height * scale) / 2 };
}

export function zoomed(view: View, factor: number, around: Point): View {
  const scale = clamped(view.scale * factor);
  const ratio = scale / view.scale;

  return { scale, x: around.x - (around.x - view.x) * ratio, y: around.y - (around.y - view.y) * ratio };
}

export const panned = (view: View, dx: number, dy: number): View => ({ ...view, x: view.x + dx, y: view.y + dy });
