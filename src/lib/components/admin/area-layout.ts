export type Coord = { x: number; y: number };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NICE_STEPS = [1, 2, 5, 10];
const DAY_START = 8;
const MONTH_START = 5;

export function niceMax(value: number) {
  if (value <= 1) {
    return 1;
  }

  const unit = Math.pow(10, Math.floor(Math.log10(value)));
  const step = NICE_STEPS.find((nice) => nice * unit >= value) ?? 1;

  return step * unit;
}

export function shortDay(day: string) {
  return `${MONTHS[Number(day.slice(MONTH_START, MONTH_START + 2)) - 1]} ${Number(day.slice(DAY_START))}`;
}

const pairOf = (coord: Coord) => `${coord.x},${coord.y}`;

export function linePath(coords: Coord[]) {
  return coords.map((coord, index) => `${index === 0 ? 'M' : 'L'}${pairOf(coord)}`).join(' ');
}

export function areaPath(coords: Coord[], baseline: number) {
  if (!coords.length) {
    return '';
  }

  const first = coords[0];
  const last = coords[coords.length - 1];

  return `${linePath(coords)} L${last.x},${baseline} L${first.x},${baseline} Z`;
}

export function splitPartial(points: { partial: boolean }[]) {
  const firstPartial = points.findIndex((point) => point.partial);

  if (firstPartial === -1) {
    return { solid: points.map((_, index) => index), dashed: [] };
  }

  const solid = Array.from({ length: firstPartial }, (_, index) => index);
  const dashed = [...(firstPartial > 0 ? [firstPartial - 1] : []), ...points.map((_, index) => index).filter((index) => index >= firstPartial)];

  return { solid, dashed };
}
