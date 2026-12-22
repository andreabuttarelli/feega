import type { Area, ComponentSpec } from '../../../packages/boards/src/component';
import { effectiveOf, sidesOfArea, type Sides } from './board-area';

export const areaView = $state({ measured: {} as Record<string, Area>, released: {} as Record<string, Sides>, dragging: null as string | null, dragSides: { w: false, h: false } as Sides });

export const areaOfItem = (key: string, spec: ComponentSpec): Area => effectiveOf(spec.area, areaView.measured[key], areaView.released[key]);

export function sidesFor(key: string, spec: ComponentSpec): Sides {
  const own = sidesOfArea(areaOfItem(key, spec));
  const dragged = areaView.dragging === key ? areaView.dragSides : { w: false, h: false };

  return { w: own.w || dragged.w, h: own.h || dragged.h };
}
