import type { FigmaNode } from './figma-file';
import { hexColour, pathData } from './safe';
import { vectorFill } from './style-decls';
import type { VectorPath } from './tree';

type Matrix = [number, number, number, number, number, number];

const INSIDE = 'INSIDE';

type Clip = NonNullable<VectorPath['clip']>;

type Geometry = FigmaNode['fillGeometry'];

type Origin = { x: number; y: number } | undefined;

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const LEAF_TYPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'REGULAR_POLYGON', 'ELLIPSE', 'RECTANGLE']);
const PLAIN_CONTAINERS = new Set(['FRAME', 'COMPONENT', 'INSTANCE']);
const CURRENT_COLOUR = 'currentColor';
const PRECISION = 10000;
const OPAQUE = 1;

const rounded = (value: number) => Math.round(value * PRECISION) / PRECISION;

function product([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix {
  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
}

function placement(node: FigmaNode, origin: Origin): Matrix {
  const turned = node.relativeTransform;
  if (turned?.[0] && turned[1]) {
    return [turned[0][0]!, turned[1][0]!, turned[0][1]!, turned[1][1]!, turned[0][2]!, turned[1][2]!];
  }
  const box = node.absoluteBoundingBox;

  return box && origin ? [1, 0, 0, 1, box.x - origin.x, box.y - origin.y] : IDENTITY;
}

function transformOf(matrix: Matrix): string | undefined {
  const same = matrix.every((value, at) => Math.abs(value - IDENTITY[at]!) < 1 / PRECISION);

  return same ? undefined : `matrix(${matrix.map(rounded).join(' ')})`;
}

const isShown = (node: FigmaNode) => node.visible !== false;

const geometryOf = (geometry: Geometry) =>
  (geometry ?? []).flatMap(({ path, windingRule }) => {
    const d = pathData(path);

    return d ? [{ d, evenOdd: windingRule === 'EVENODD' }] : [];
  });

const TRANSLUCENT = /^rgba\((\d{1,3}), (\d{1,3}), (\d{1,3}), ([\d.]+)\)$/;
const HEX_DIGITS = 16;
const HEX_WIDTH = 2;

const hexOf = (channel: string) => Number(channel).toString(HEX_DIGITS).padStart(HEX_WIDTH, '0');

function paintOf(node: FigmaNode): { fill: string; alpha: number } {
  const css = vectorFill(node) ?? '';
  const translucent = TRANSLUCENT.exec(css);
  const fill = translucent ? hexColour(`#${hexOf(translucent[1]!)}${hexOf(translucent[2]!)}${hexOf(translucent[3]!)}`) : hexColour(css);

  return { fill: fill ?? CURRENT_COLOUR, alpha: translucent ? Number(translucent[4]) : OPAQUE };
}

const hasPaint = (paints: FigmaNode['fills']) => (paints ?? []).some((paint) => paint.visible !== false);

function leafShapes(node: FigmaNode, matrix: Matrix, opacity: number): VectorPath[] {
  const transform = transformOf(matrix);
  const styled = (paint: { fill: string; alpha: number }) => {
    const shown = rounded(opacity * paint.alpha);

    return { fill: paint.fill, ...(transform && { transform }), ...(shown < OPAQUE && { opacity: shown }) };
  };
  const filled = node.fills === undefined || hasPaint(node.fills) ? geometryOf(node.fillGeometry).map((shape) => ({ ...shape, ...styled(paintOf(node)) })) : [];
  const strokePaint = paintOf({ ...node, fills: node.strokes });
  const inside = node.strokeAlign === INSIDE ? geometryOf(node.fillGeometry).map(({ d }) => ({ d })) : [];
  const outlined = (shape: { d: string; evenOdd: boolean }) => ({ ...shape, ...styled(strokePaint), ...(inside.length && { clip: inside }) });
  const along = (shape: { d: string; evenOdd: boolean }) => ({ ...shape, stroke: { colour: strokePaint.fill, width: Number.isFinite(Number(node.strokeWeight)) && Number(node.strokeWeight) > 0 ? Number(node.strokeWeight) : 1, round: node.strokeCap === 'ROUND' }, ...styled({ fill: 'none', alpha: strokePaint.alpha }) });
  const stroked = hasPaint(node.strokes) ? geometryOf(node.strokeGeometry).map(node.strokeCenterline ? along : outlined) : [];

  return [...filled, ...stroked];
}

const isLeaf = (node: FigmaNode) => LEAF_TYPES.has(node.type) && (geometryOf(node.fillGeometry).length > 0 || geometryOf(node.strokeGeometry).length > 0);

function isPlainFrame(node: FigmaNode): boolean {
  const flat = !node.layoutMode || node.layoutMode === 'NONE';

  return flat && !hasPaint(node.fills) && !hasPaint(node.strokes) && !node.effects?.length && !node.cornerRadius;
}

function isContainer(node: FigmaNode): boolean {
  return node.type === 'GROUP' || (PLAIN_CONTAINERS.has(node.type) && isPlainFrame(node));
}

function onlyDrawing(node: FigmaNode): boolean {
  if (!isShown(node)) {
    return true;
  }
  if (isLeaf(node)) {
    return true;
  }

  return isContainer(node) && (node.children ?? []).every(onlyDrawing);
}

function drawn(node: FigmaNode, matrix: Matrix, opacity: number, clip: Clip | undefined): VectorPath[] {
  if (!isShown(node)) {
    return [];
  }
  const own = opacity * (node.opacity ?? OPAQUE);
  if (isLeaf(node)) {
    return leafShapes(node, matrix, own).map((shape) => ({ ...(clip && { clip }), ...shape }));
  }
  const out: VectorPath[] = [];
  let masked = clip;
  for (const child of node.children ?? []) {
    const at = product(matrix, placement(child, node.absoluteBoundingBox));
    if (child.isMask) {
      masked = [...(masked ?? []), ...drawn({ ...child, isMask: false }, at, OPAQUE, undefined).map(({ d, transform }) => ({ d, ...(transform && { transform }) }))];
      continue;
    }
    out.push(...drawn(child, at, own, masked));
  }

  return out;
}

export function drawingOf(node: FigmaNode): VectorPath[] | null {
  if (!isLeaf(node) && !(isContainer(node) && onlyDrawing(node))) {
    return null;
  }
  const shapes = drawn(node, IDENTITY, OPAQUE, undefined);

  return shapes.length ? shapes : null;
}
