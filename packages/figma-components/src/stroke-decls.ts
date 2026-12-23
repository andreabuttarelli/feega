import type { FigmaNode, FigmaPaint } from './figma-file';
import { colour, plain, px } from './paint-css';
import type { Decl } from './tree';

type Side = 'top' | 'right' | 'bottom' | 'left';

type Weights = Record<Side, number>;

type Ring = { inside: boolean; share: number };

const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];
const INWARD: Record<Side, [number, number]> = { top: [0, 1], right: [-1, 0], bottom: [0, -1], left: [1, 0] };
const OUTWARD_SIGN = -1;

const RINGS: Record<string, Ring[]> = {
  INSIDE: [{ inside: true, share: 1 }],
  OUTSIDE: [{ inside: false, share: 1 }],
  CENTER: [{ inside: true, share: 0.5 }, { inside: false, share: 0.5 }]
};
const DEFAULT_ALIGN = 'INSIDE';

const TEXT_STROKES: Record<string, { grow: number; order?: string }> = {
  OUTSIDE: { grow: 2, order: 'stroke fill' },
  CENTER: { grow: 1 },
  INSIDE: { grow: 1 }
};
const DEFAULT_TEXT_ALIGN = 'CENTER';

const inkOf = (paint: FigmaPaint) => colour(paint.color!, paint.opacity);

const solids = (node: FigmaNode): FigmaPaint[] => (node.strokes ?? []).filter((paint) => paint.type === 'SOLID' && paint.visible !== false && paint.color);

function weightsOf(node: FigmaNode): Weights {
  const own = node.individualStrokeWeights;
  const uniform = node.strokeWeight ?? 0;

  return Object.fromEntries(SIDES.map((side) => [side, Math.max(own ? (own[side] ?? 0) : uniform, 0)])) as Weights;
}

const length = (value: number) => (value === 0 ? '0' : px(value));

function ringOf(weights: Weights, { inside, share }: Ring, ink: string): string[] {
  const widths = SIDES.map((side) => weights[side] * share);
  const lead = inside ? 'inset ' : '';
  if (widths.every((width) => width > 0 && width === widths[0])) {
    return [`${lead}0 0 0 ${px(widths[0]!)} ${ink}`];
  }

  return SIDES.flatMap((side, at) => {
    if (widths[at] === 0) {
      return [];
    }
    const sign = inside ? 1 : OUTWARD_SIGN;
    const [x, y] = INWARD[side].map((step) => step * sign * widths[at]!);

    return [`${lead}${length(x!)} ${length(y!)} 0 0 ${ink}`];
  });
}

const isDashed = (node: FigmaNode) => (node.strokeDashes ?? []).some((dash) => dash > 0);

export function strokeShadows(node: FigmaNode): string[] {
  if (isDashed(node)) {
    return [];
  }
  const weights = weightsOf(node);
  const rings = RINGS[node.strokeAlign ?? DEFAULT_ALIGN] ?? RINGS[DEFAULT_ALIGN]!;

  return [...solids(node)].reverse().flatMap((paint) => rings.flatMap((ring) => ringOf(weights, ring, inkOf(paint))));
}

export function strokeOutline(node: FigmaNode): Decl[] {
  const paint = solids(node).at(-1);
  const width = Math.max(...Object.values(weightsOf(node)));
  if (!isDashed(node) || !paint || width <= 0) {
    return [];
  }
  const rings = RINGS[node.strokeAlign ?? DEFAULT_ALIGN] ?? RINGS[DEFAULT_ALIGN]!;
  const inward = rings.filter((ring) => ring.inside).reduce((sum, ring) => sum + ring.share, 0);
  const style = node.strokeDashes![0]! <= width ? 'dotted' : 'dashed';

  return [['outline', plain(`${px(width)} ${style} ${inkOf(paint)}`)], ['outline-offset', plain(px(-width * inward))]];
}

export function strokeText(node: FigmaNode): Decl[] {
  const paint = solids(node).at(-1);
  const width = node.strokeWeight ?? 0;
  if (!paint || width <= 0) {
    return [];
  }
  const { grow, order } = TEXT_STROKES[node.strokeAlign ?? DEFAULT_TEXT_ALIGN] ?? TEXT_STROKES[DEFAULT_TEXT_ALIGN]!;

  return [['-webkit-text-stroke', plain(`${px(width * grow)} ${inkOf(paint)}`)], ...(order ? [['paint-order', plain(order)] as Decl] : [])];
}

export function strokeSignature(node: FigmaNode): string {
  return JSON.stringify([solids(node), weightsOf(node), node.strokeAlign, node.strokeDashes ?? []]);
}
