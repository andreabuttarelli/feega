import type { FigmaNode, FigmaPaint } from './figma-file';

export enum MarkKind {
  Stroke = 'stroke',
  Fill = 'fill',
  Text = 'text',
  Drawing = 'drawing'
}

type Side = 'top' | 'right' | 'bottom' | 'left';

export type Mark = { id: string; name: string; kind: MarkKind; x: number; y: number; width: number; height: number; side?: Side; weight?: number; align?: string; alpha: number };

export type Pixel = { r: number; g: number; b: number; alpha: number };

export type Sampler = (x: number, y: number) => Pixel;

const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];
const DRAWINGS = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'REGULAR_POLYGON', 'ELLIPSE']);
const ICON_FONT_GLYPHS = /^[-\u{F0000}-\u{10FFFF}\s]+$/u;
const MIN_ALPHA = 0.05;
const SLACK = 2;
const STEPS = 5;
const ALONG_START = 0.2;
const ALONG_SPAN = 0.6;
const NEEDED_STROKE_HITS = 3;
const SEEN_DIFFERENCE = 3;
const INK_DIFFERENCE = 40;
const INK_PIXELS = 2;
const BASELINE_GAP = 3;
const FILL_GRID = 3;
const FILL_ALPHA_SHARE = 0.4;
const OPAQUE = 1;

const shown = (paint: FigmaPaint) => paint.visible !== false && (paint.opacity ?? OPAQUE) * (paint.color?.a ?? OPAQUE) > MIN_ALPHA;

const alphaOf = (paints: FigmaPaint[] | undefined) => Math.max(0, ...(paints ?? []).filter(shown).map((paint) => (paint.opacity ?? OPAQUE) * (paint.color?.a ?? OPAQUE)));

function weightsOf(node: FigmaNode): Record<Side, number> {
  const own = node.individualStrokeWeights;

  return Object.fromEntries(SIDES.map((side) => [side, own ? (own[side] ?? 0) : (node.strokeWeight ?? 0)])) as Record<Side, number>;
}

const isStraight = (node: FigmaNode) => {
  const [[a = 1, c = 0] = [], [b = 0, d = 1] = []] = node.relativeTransform ?? [];

  return Math.abs(a - 1) < 0.001 && Math.abs(d - 1) < 0.001 && Math.abs(b) < 0.001 && Math.abs(c) < 0.001;
};

function marksFor(node: FigmaNode, origin: { x: number; y: number }): Mark[] {
  const box = node.absoluteBoundingBox;
  if (!box || (node.opacity ?? OPAQUE) <= 0) {
    return [];
  }
  const place = { x: box.x - origin.x, y: box.y - origin.y, width: box.width, height: box.height };
  const base = { id: node.id, name: node.name, ...place };
  if (node.type === 'TEXT') {
    return node.characters?.trim() && !ICON_FONT_GLYPHS.test(node.characters) && alphaOf(node.fills) > 0 ? [{ ...base, kind: MarkKind.Text, alpha: alphaOf(node.fills) }] : [];
  }
  if (DRAWINGS.has(node.type)) {
    const alpha = Math.max(alphaOf(node.fills), alphaOf(node.strokes));

    return alpha > 0 ? [{ ...base, kind: MarkKind.Drawing, alpha }] : [];
  }
  const fill = alphaOf(node.fills);
  const marks: Mark[] = fill > 0 && node.type !== 'COMPONENT_SET' ? [{ ...base, kind: MarkKind.Fill, alpha: fill }] : [];
  const stroke = alphaOf(node.strokes);
  if (stroke === 0 || !isStraight(node) || (node.strokeDashes ?? []).length > 0) {
    return marks;
  }
  const weights = weightsOf(node);

  return [...marks, ...SIDES.filter((side) => weights[side] > 0).map((side): Mark => ({ ...base, kind: MarkKind.Stroke, side, weight: weights[side], align: node.strokeAlign, alpha: stroke }))];
}

export function marksOf(root: FigmaNode): Mark[] {
  const origin = { x: root.absoluteBoundingBox?.x ?? 0, y: root.absoluteBoundingBox?.y ?? 0 };
  const walk = (node: FigmaNode): Mark[] => (node.visible === false || node.opacity === 0 ? [] : [...marksFor(node, origin), ...(node.children ?? []).flatMap(walk)]);

  return walk(root);
}

const distance = (a: Pixel, b: Pixel) => (Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b)) / 3;

const differs = (a: Pixel, b: Pixel) => Math.abs(a.alpha - b.alpha) > 0.1 || distance(a, b) >= SEEN_DIFFERENCE;

const DEFAULT_ALIGN = 'INSIDE';

const DEPTHS: Record<string, [number, number]> = { INSIDE: [0, 1], OUTSIDE: [-1, 0], CENTER: [-1, 1] };

const REFERENCES: Record<string, (inner: Pixel, outer: Pixel) => Pixel[]> = { INSIDE: (inner) => [inner], OUTSIDE: (_, outer) => [outer], CENTER: (inner, outer) => [inner, outer] };

const ALONG: Record<Side, { horizontal: boolean; inward: number }> = { top: { horizontal: true, inward: 1 }, bottom: { horizontal: true, inward: -1 }, left: { horizontal: false, inward: 1 }, right: { horizontal: false, inward: -1 } };

function edgeOf(mark: Mark): number {
  const { side } = mark;

  return side === 'top' ? mark.y : side === 'bottom' ? mark.y + mark.height : side === 'left' ? mark.x : mark.x + mark.width;
}

function strokeSeen(mark: Mark, sampler: Sampler): boolean {
  const { horizontal, inward } = ALONG[mark.side!];
  const weight = mark.weight!;
  const reach = Math.ceil(weight) + SLACK;
  const span = horizontal ? mark.width : mark.height;
  const start = (horizontal ? mark.x : mark.y) + span * ALONG_START;
  let hits = 0;
  for (let step = 0; step < STEPS; step++) {
    const along = Math.round(start + (span * ALONG_SPAN * step) / (STEPS - 1));
    const at = (depth: number) => {
      const across = Math.round(edgeOf(mark) + inward * depth) - (inward < 0 ? 1 : 0);

      return horizontal ? sampler(along, across) : sampler(across, along);
    };
    const baseline = at(reach + BASELINE_GAP);
    const outer = at(-(reach + BASELINE_GAP));
    const [near, far] = DEPTHS[mark.align ?? DEFAULT_ALIGN] ?? DEPTHS[DEFAULT_ALIGN]!;
    const band = Array.from({ length: (far - near) * reach + 1 }, (_, at2) => at(near * reach + at2));
    const references = REFERENCES[mark.align ?? DEFAULT_ALIGN]?.(baseline, outer) ?? [baseline];
    hits += band.some((pixel) => references.some((reference) => differs(pixel, reference))) ? 1 : 0;
  }

  return hits >= NEEDED_STROKE_HITS;
}

function textSeen(mark: Mark, sampler: Sampler): boolean {
  const cells: Pixel[] = [];
  for (let y = Math.floor(mark.y); y < mark.y + mark.height; y++) {
    for (let x = Math.floor(mark.x); x < mark.x + mark.width; x++) {
      cells.push(sampler(x, y));
    }
  }
  const middle = cells[Math.floor(cells.length / 2)];
  const sorted = [...cells].sort((a, b) => a.r + a.g + a.b - (b.r + b.g + b.b));
  const typical = sorted[Math.floor(sorted.length / 2)] ?? middle;

  return typical !== undefined && cells.filter((pixel) => distance(pixel, typical) > INK_DIFFERENCE || Math.abs(pixel.alpha - typical.alpha) > 0.5).length >= INK_PIXELS;
}

function drawingSeen(mark: Mark, sampler: Sampler): boolean {
  const width = Math.max(mark.width, 1);
  const height = Math.max(mark.height, 1);
  const grid = Math.max(2, Math.ceil(Math.max(width, height)));
  const reach = Math.ceil(Math.max(width, height) / grid);
  for (let y = 0; y <= height; y += reach) {
    for (let x = 0; x <= width; x += reach) {
      if (sampler(Math.round(mark.x + x), Math.round(mark.y + y)).alpha > MIN_ALPHA) {
        return true;
      }
    }
  }

  return false;
}

function fillSeen(mark: Mark, sampler: Sampler): boolean {
  for (let row = 1; row <= FILL_GRID; row++) {
    for (let column = 1; column <= FILL_GRID; column++) {
      const x = mark.x + (mark.width * column) / (FILL_GRID + 1);
      const y = mark.y + (mark.height * row) / (FILL_GRID + 1);
      const inside = sampler(Math.round(x), Math.round(y));
      const beside = sampler(Math.round(mark.x) - BASELINE_GAP, Math.round(y));
      if (inside.alpha >= mark.alpha * FILL_ALPHA_SHARE && differs(inside, beside)) {
        return true;
      }
    }
  }

  return false;
}

const CHECKS: Record<MarkKind, (mark: Mark, sampler: Sampler) => boolean> = {
  [MarkKind.Stroke]: strokeSeen,
  [MarkKind.Fill]: fillSeen,
  [MarkKind.Text]: textSeen,
  [MarkKind.Drawing]: drawingSeen
};

export const missedMarks = (marks: Mark[], sampler: Sampler): Mark[] => marks.filter((mark) => !CHECKS[mark.kind](mark, sampler));
