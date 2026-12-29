import type { Matrix } from './matrix';
import { outlineOf, SHAPES, type ShapeRow } from './shapes';

export const BALL = 40;
export const CENTRE = 20;
export const PAD = 6;
export const VIEW = BALL + PAD * 2;
export const BODY_SHARE = 0.9;

const WIDE = 100;
const MID = 40;
const CELL_WIDE = 3;
const CELL_MID = 2;
const CELL_SMALL = 1.5;

const outlines = new Map<string, string>();

export const shapeOf = (id: string): ShapeRow => SHAPES.find((row) => row.id === id) ?? SHAPES[0];

export const outlineFor = (id: string): string => {
  const known = outlines.get(id);
  if (known) {
    return known;
  }

  const path = outlineOf(shapeOf(id));
  outlines.set(id, path);

  return path;
};

export const cellsFor = (size: number): number => {
  const cell = size > WIDE ? CELL_WIDE : size > MID ? CELL_MID : CELL_SMALL;

  return Math.round((size * VIEW) / BALL / cell);
};

export const fitTransform = (row: ShapeRow): string => `translate(${CENTRE} ${CENTRE + row.lift}) scale(${row.fit}) translate(${-CENTRE} ${-CENTRE})`;

export const fitMatrix = (row: ShapeRow): Matrix => [row.fit, 0, 0, row.fit, CENTRE - row.fit * CENTRE, CENTRE + row.lift - row.fit * CENTRE];
