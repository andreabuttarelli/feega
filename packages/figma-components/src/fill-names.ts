import type { DesignComponent } from './tree';

type Rgb = [number, number, number];

const NAMED: Record<string, Rgb> = {
  red: [239, 68, 68],
  orange: [249, 115, 22],
  amber: [245, 158, 11],
  yellow: [234, 179, 8],
  green: [34, 197, 94],
  teal: [20, 184, 166],
  cyan: [6, 182, 212],
  blue: [59, 130, 246],
  indigo: [99, 102, 241],
  purple: [168, 85, 247],
  pink: [236, 72, 153],
  gray: [107, 114, 128],
  grey: [107, 114, 128],
  black: [0, 0, 0],
  white: [255, 255, 255]
};

const NEAR_ENOUGH = 90;
const FILL_PROPERTY = 'background-color';
const HEX_RADIX = 16;

function parse(colour: string): Rgb | null {
  const hex = colour.match(/^#([0-9a-f]{6})/i)?.[1];
  if (hex) {
    return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), HEX_RADIX)) as Rgb;
  }
  const parts = colour.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);

  return parts ? [Number(parts[1]), Number(parts[2]), Number(parts[3])] : null;
}

const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function fillOf(component: DesignComponent, key: string, option: string): Rgb | null {
  const variant = component.variants.find((candidate) => candidate.values[key] === option);
  const literal = variant?.root.decls.find(([property]) => property === FILL_PROPERTY)?.[1].literal;

  return literal ? parse(literal) : null;
}

export function nearestName(fill: Rgb, names: string[]): string | undefined {
  const scored = names.flatMap((name) => (NAMED[name.toLowerCase()] ? [{ name, gap: distance(fill, NAMED[name.toLowerCase()]!) }] : []));
  const [best] = scored.sort((a, b) => a.gap - b.gap);

  return best && best.gap <= NEAR_ENOUGH ? best.name : undefined;
}
