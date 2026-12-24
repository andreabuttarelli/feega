export type Pt = { x: number; y: number };
export type Card = { id: string; x: number; y: number; w: number; h: number };
export type RouteLine = { id: string; from: string; to: string; start: Pt };

export const LANE_PAD = 24;
export const SLOT = 6;
export const ENTRY_DROP = 24;
export const HEADER_CLEAR = 90;
const CORNER = 8;
const FIRST_LANE = -1;

type Use = { line: RouteLine; src: Card; dst: Card; sc: number; tc: number };

const unique = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);

export function routeLines(cards: Card[], lines: RouteLine[]): Map<string, Pt[]> {
  const xs = unique(cards.map((card) => card.x));
  const byId = new Map(cards.map((card) => [card.id, card]));
  const colOf = (card: Card) => xs.indexOf(card.x);
  const columns = xs.map((x) => cards.filter((card) => card.x === x).sort((a, b) => a.y - b.y));
  const right = columns.map((one) => Math.max(...one.map((card) => card.x + card.w)));
  const left = xs[0] ?? 0;
  const top = Math.min(...cards.map((card) => card.y));

  const uses: Use[] = lines.flatMap((line) => {
    const src = byId.get(line.from);
    const dst = byId.get(line.to);

    return src && dst ? [{ line, src, dst, sc: colOf(src), tc: colOf(dst) }] : [];
  });

  const exitLane = (use: Use) => use.sc;
  const entryLane = (use: Use) => use.tc - 1;
  const needsRow = (use: Use) => use.tc <= use.sc || use.tc - use.sc > 1;
  const spanOf = (use: Use): [number, number] => (use.tc <= use.sc ? [use.tc, use.sc] : [use.sc + 1, use.tc - 1]);

  const gaps = (from: number, to: number, above: boolean) => {
    const spans = columns.slice(from, to + 1).flat();
    const options = columns.flatMap((one) => one.slice(1).map((card, index) => (one[index].y + one[index].h + card.y) / 2));

    return [...(above ? [top - HEADER_CLEAR] : []), ...options].filter((y) => !spans.some((card) => y > card.y && y < card.y + card.h));
  };

  const rows = new Map<number, Use[]>();
  const lanes = new Map<number, Use[]>();
  const hyOf = new Map<string, number>();

  for (const use of uses) {
    if (needsRow(use)) {
      const [lo, hi] = spanOf(use);
      const found = gaps(lo, hi, use.tc < use.sc);
      const options = found.length > 0 ? found : [top - HEADER_CLEAR];
      const hy = options.reduce((best, y) => (Math.abs(y - use.line.start.y) < Math.abs(best - use.line.start.y) ? y : best), options[0]);
      hyOf.set(use.line.id, hy);
      rows.set(hy, [...(rows.get(hy) ?? []), use]);
    }
    for (const key of new Set([exitLane(use), entryLane(use)])) {
      lanes.set(key, [...(lanes.get(key) ?? []), use]);
    }
  }

  const slotIn = (list: Use[], use: Use, size: number) => {
    const ordered = [...list].sort((a, b) => a.dst.y - b.dst.y || a.line.id.localeCompare(b.line.id));

    return ordered.indexOf(use) * size;
  };

  const laneX = (key: number, use: Use) => {
    const offset = slotIn(lanes.get(key) ?? [use], use, SLOT);

    return key === FIRST_LANE ? left - LANE_PAD - offset : right[key] + LANE_PAD + offset;
  };

  const result = new Map<string, Pt[]>();

  for (const use of uses) {
    const start = use.line.start;
    const ty = use.dst.y + Math.min(ENTRY_DROP, use.dst.h / 2);
    const out = laneX(exitLane(use), use);
    const into = laneX(entryLane(use), use);
    const edge = use.dst.x;
    const hy = hyOf.get(use.line.id);
    const points: Pt[] = [start, { x: out, y: start.y }];

    if (hy !== undefined) {
      const lift = hy - slotIn(rows.get(hy) ?? [use], use, SLOT);
      points.push({ x: out, y: lift }, { x: into, y: lift });
    }
    points.push({ x: into, y: ty }, { x: edge, y: ty });
    result.set(use.line.id, points);
  }

  return result;
}

export function roundedPath(points: Pt[]): string {
  const parts = [`M ${points[0].x} ${points[0].y}`];
  for (let index = 1; index < points.length - 1; index++) {
    const [before, here, after] = [points[index - 1], points[index], points[index + 1]];
    const inLen = Math.hypot(here.x - before.x, here.y - before.y);
    const outLen = Math.hypot(after.x - here.x, after.y - here.y);
    const r = Math.min(CORNER, inLen / 2, outLen / 2);
    if (r === 0) {
      continue;
    }
    const a = { x: here.x - ((here.x - before.x) / inLen) * r, y: here.y - ((here.y - before.y) / inLen) * r };
    const b = { x: here.x + ((after.x - here.x) / outLen) * r, y: here.y + ((after.y - here.y) / outLen) * r };
    parts.push(`L ${a.x} ${a.y} Q ${here.x} ${here.y} ${b.x} ${b.y}`);
  }
  const end = points[points.length - 1];
  parts.push(`L ${end.x} ${end.y}`);

  return parts.join(' ');
}
