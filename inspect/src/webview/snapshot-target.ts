const SNAP_PREFIX = 'snap ';

export type Rect = { x: number; y: number; w: number; h: number };

export type Point = { x: number; y: number };

export type SnapTarget = { card: string; label: string; url: string; rect: Rect };

export const selectorOfTarget = (target: SnapTarget): string => `${SNAP_PREFIX}${JSON.stringify(target)}`;

export function targetOfSelector(selector: string): SnapTarget | null {
  if (!selector.startsWith(SNAP_PREFIX)) {
    return null;
  }
  try {
    return JSON.parse(selector.slice(SNAP_PREFIX.length)) as SnapTarget;
  } catch {
    return null;
  }
}

export function targetLines(target: SnapTarget): string[] {
  const { x, y, w, h } = target.rect;
  const area = w === 0 && h === 0 ? `point at x ${x}, y ${y}` : `x ${x}, y ${y}, ${w} × ${h}`;

  return [`snapshot: ${target.label} (${target.card})`, `page: ${target.url}`, `area: ${area} (page pixels)`];
}
