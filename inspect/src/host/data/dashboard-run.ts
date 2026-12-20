import { Agg, BlockKind, type Block, type BlockSource, type Dashboard } from './dashboard-spec';
import { ChartType, type Cell, type Row } from './data-model';

export enum ResultKind {
  Metric = 'metric',
  Chart = 'chart',
  Table = 'table',
  List = 'list',
  Markdown = 'markdown',
  Error = 'error'
}

export type ChartPoint = { x: string; y: number };

export type BlockResult =
  | { kind: ResultKind.Metric; title: string; value: number | null; delta: number | null }
  | { kind: ResultKind.Chart; title: string; chart: ChartType; points: ChartPoint[] }
  | { kind: ResultKind.Table; title: string; columns: string[]; rows: Row[] }
  | { kind: ResultKind.List; title: string; items: { label: string; subtitle?: string }[] }
  | { kind: ResultKind.Markdown; title: string; text: string }
  | { kind: ResultKind.Error; title: string; problem: string };

export type DashboardResult = { id: string; title: string; description: string; blocks: BlockResult[]; at: number };

type Deps = { read: (source: BlockSource) => Promise<Row[]>; readText: (path: string) => Promise<string>; now: () => number };

const DAY_MS = 86_400_000;
const PERCENT = 100;
const TENTH = 10;

const num = (cell: Cell | undefined): number | null => (typeof cell === 'number' && Number.isFinite(cell) ? cell : null);
const show = (cell: Cell | undefined): string => (cell === null || cell === undefined ? '' : String(cell));

const AGGREGATE: Record<Agg, (values: number[]) => number> = {
  [Agg.Count]: (values) => values.length,
  [Agg.Sum]: (values) => values.reduce((total, v) => total + v, 0),
  [Agg.Avg]: (values) => (values.length ? AGGREGATE[Agg.Sum](values) / values.length : 0),
  [Agg.Min]: (values) => Math.min(...values),
  [Agg.Max]: (values) => Math.max(...values)
};

function valueOf(rows: Row[], agg: Agg, field?: string): number | null {
  if (agg === Agg.Count) {
    return rows.length;
  }
  const values = rows.flatMap((row) => num(row[field ?? ''])?.valueOf() ?? []);

  return values.length ? AGGREGATE[agg](values) : null;
}

const within = (rows: Row[], by: string, from: number, to: number) =>
  rows.filter((row) => {
    const time = Date.parse(show(row[by]));

    return time > from && time <= to;
  });

function sortedBy(rows: Row[], sort: string): Row[] {
  const [column, dir] = sort.split(' ');
  const sign = dir === 'desc' ? -1 : 1;

  return [...rows].sort((a, b) => {
    const [x, y] = [a[column], b[column]];
    if (typeof x === 'number' && typeof y === 'number') {
      return (x - y) * sign;
    }

    return show(x).localeCompare(show(y)) * sign;
  });
}

const BLOCKS: { [K in BlockKind]: (block: Extract<Block, { kind: K }>, rows: Row[], deps: Deps) => BlockResult | Promise<BlockResult> } = {
  [BlockKind.Metric]: (block, rows, deps) => {
    const title = block.title ?? '';
    if (!block.days || !block.by) {
      return { kind: ResultKind.Metric, title, value: valueOf(rows, block.agg, block.field), delta: null };
    }
    const now = deps.now();
    const span = block.days * DAY_MS;
    const value = valueOf(within(rows, block.by, now - span, now), block.agg, block.field);
    const before = valueOf(within(rows, block.by, now - 2 * span, now - span), block.agg, block.field);
    const delta = value === null || !before ? null : Math.round(((value - before) / before) * PERCENT * TENTH) / TENTH;

    return { kind: ResultKind.Metric, title, value, delta };
  },
  [BlockKind.Chart]: (block, rows) => ({
    kind: ResultKind.Chart,
    title: block.title ?? '',
    chart: block.chart,
    points: rows.flatMap((row) => {
      const y = num(row[block.y]);

      return y === null ? [] : [{ x: show(row[block.x]), y }];
    })
  }),
  [BlockKind.Table]: (block, rows) => {
    const ordered = block.sort ? sortedBy(rows, block.sort) : rows;

    return { kind: ResultKind.Table, title: block.title ?? '', columns: block.columns ?? Object.keys(rows[0] ?? {}), rows: ordered.slice(0, block.limit) };
  },
  [BlockKind.List]: (block, rows) => ({
    kind: ResultKind.List,
    title: block.title ?? '',
    items: rows.slice(0, block.limit).map((row) => ({ label: show(row[block.label]), ...(block.subtitle && { subtitle: show(row[block.subtitle]) }) }))
  }),
  [BlockKind.Markdown]: async (block, _rows, deps) => ({ kind: ResultKind.Markdown, title: block.title ?? '', text: block.text ?? (await deps.readText(block.path ?? '')) })
};

async function runBlock(block: Block, deps: Deps): Promise<BlockResult> {
  try {
    const rows = block.kind === BlockKind.Markdown ? [] : await deps.read(block.source);

    return await (BLOCKS[block.kind] as (b: Block, r: Row[], d: Deps) => BlockResult | Promise<BlockResult>)(block, rows, deps);
  } catch (error) {
    return { kind: ResultKind.Error, title: block.title ?? '', problem: (error as Error).message };
  }
}

export async function runDashboard(id: string, dashboard: Dashboard, deps: Deps): Promise<DashboardResult> {
  const blocks = await Promise.all(dashboard.blocks.map((block) => runBlock(block, deps)));

  return { id, title: dashboard.title, description: dashboard.description, blocks, at: deps.now() };
}
