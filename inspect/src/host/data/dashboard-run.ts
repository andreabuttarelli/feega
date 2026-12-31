import { NeedsSecret, type SecretAsk } from './needs-secret';
import type { Display } from './display-spec';
import { Interval, initialControls, type ControlState, type ControlsSpec } from './dashboard-controls';
import { groupedValues, rowsIn, spansOf, timeSeries, valueOf, withFilters, type Series, type Spans } from './dashboard-query';
import { BlockKind, ChartStyle, type Block, type BlockSource, type Dashboard, type Field, type Metric } from './dashboard-spec';
import { columnTypeOf } from './column-types';
import type { Cell, ColumnType, Row } from './data-model';
import type { FnOp } from './fn-spec';
import { INTERACTIVE_ROWS_MAX } from './interactive-limits';
import type { TabIcon } from './view-icon';

export enum ResultKind {
  Metric = 'metric',
  Chart = 'chart',
  Funnel = 'funnel',
  Table = 'table',
  Cohort = 'cohort',
  Top = 'top',
  Donut = 'donut',
  List = 'list',
  Markdown = 'markdown',
  Button = 'button',
  Form = 'form',
  Interactive = 'interactive',
  Error = 'error'
}

export type FunnelStep = { label: string; count: number; step: number | null; overall: number };
export type CohortRow = { cohort: string; cells: (number | null)[] };
export type Ranked = { label: string; value: number; delta: number | null };
export type ChartSeries = Series & { dashed?: boolean };

type Body =
  | { kind: ResultKind.Metric; title: string; value: number | null; delta: number | null; spark: number[] | null }
  | { kind: ResultKind.Chart; title: string; chart: ChartStyle; labels: string[]; series: ChartSeries[] }
  | { kind: ResultKind.Funnel; title: string; steps: FunnelStep[] }
  | { kind: ResultKind.Table; title: string; columns: string[]; rows: Row[]; rowActions?: string[]; writable?: TableWrites; display?: Record<string, Display> }
  | { kind: ResultKind.Cohort; title: string; periods: string[]; rows: CohortRow[] }
  | { kind: ResultKind.Top; title: string; items: Ranked[] }
  | { kind: ResultKind.Donut; title: string; slices: { label: string; value: number }[] }
  | { kind: ResultKind.List; title: string; items: { label: string; subtitle?: string }[] }
  | { kind: ResultKind.Markdown; title: string; text: string }
  | { kind: ResultKind.Button; title: string; label: string }
  | { kind: ResultKind.Form; title: string; fields: Field[]; submit: string }
  | { kind: ResultKind.Interactive; key: string; title: string; html: string; css?: string; js?: string; height?: number; data: Record<string, Row[]>; errors: Record<string, string> }
  | { kind: ResultKind.Error; title: string; problem: string; waiting?: true };

export type TableWrites = { key: string[]; columns: string[]; ops: FnOp[]; types: Record<string, ColumnType> };

export type BlockRun = { rows: number | null; ms: number; error?: string };

export type BlockResult = Body & { span: number; section?: string; ran: BlockRun };

export type DashboardResult = { id: string; title: string; description: string; controls: ControlsSpec | null; state: ControlState; options: Record<string, string[]>; blocks: BlockResult[]; at: number; cardState?: Record<string, unknown>; icon?: TabIcon; functions?: FnView; secrets?: SecretAsk[]; page?: true; autoUpdate?: boolean; share?: { url: string } };

export type FnView = { file: string; names: string[]; reads: string[]; key: string; approved: boolean; writes: boolean; problem?: string };

export type RunDeps = { read: (source: BlockSource) => Promise<Row[]>; readText: (path: string) => Promise<string>; now: () => number };

type Context = { state: ControlState; spans: Spans; now: number; readText: RunDeps['readText']; clock: () => number; read: (source: BlockSource) => Promise<Row[]> };

const DAY_MS = 86_400_000;
const PERCENT = 100;
const TENTH = 10;
const TOP_DEFAULT = 5;
const FULL_ROW = 12;

const SPAN: Record<BlockKind, number> = {
  [BlockKind.Metric]: 3,
  [BlockKind.Chart]: FULL_ROW,
  [BlockKind.Funnel]: 6,
  [BlockKind.Breakdown]: FULL_ROW,
  [BlockKind.Cohort]: FULL_ROW,
  [BlockKind.Top]: 6,
  [BlockKind.Donut]: 4,
  [BlockKind.Table]: FULL_ROW,
  [BlockKind.List]: 6,
  [BlockKind.Markdown]: FULL_ROW,
  [BlockKind.Button]: 3,
  [BlockKind.Form]: 6,
  [BlockKind.Interactive]: 6
};

const num = (cell: Cell | undefined): number | null => (typeof cell === 'number' && Number.isFinite(cell) ? cell : null);
const show = (cell: Cell | undefined): string => (cell === null || cell === undefined ? '' : String(cell));
const round = (value: number) => Math.round(value * TENTH) / TENTH;
const change = (value: number | null, before: number | null) => (value === null || !before ? null : round(((value - before) / before) * PERCENT));

function sortedBy(rows: Row[], sort: string): Row[] {
  const [column, dir] = sort.split(' ');
  const sign = dir === 'desc' ? -1 : 1;

  return [...rows].sort((a, b) => {
    const [x, y] = [a[column], b[column]];

    return typeof x === 'number' && typeof y === 'number' ? (x - y) * sign : show(x).localeCompare(show(y)) * sign;
  });
}

type Scoped = { now: Row[]; before: Row[] | null };

type Sourceless = BlockKind.Markdown | BlockKind.Button | BlockKind.Form | BlockKind.Interactive;
type Data = Exclude<Block, { kind: Sourceless }>;

function scope(block: Data, rows: Row[], { state, spans }: Context): Scoped {
  const kept = withFilters(withFilters(rows, block.where ?? {}), state.filters);
  const by = 'by' in block ? block.by : undefined;
  if (!by) {
    return { now: kept, before: null };
  }

  return { now: rowsIn(kept, by, spans.current), before: state.compare ? rowsIn(kept, by, spans.previous) : null };
}

const metricLabel = (metric: Metric) => metric.label ?? (metric.field ? `${metric.agg} ${metric.field}` : 'Count');

type Run<K extends BlockKind> = (block: Extract<Block, { kind: K }>, rows: Row[], ctx: Context, index: number) => Body | Promise<Body>;

const BLOCKS: { [K in BlockKind]: Run<K> } = {
  [BlockKind.Metric]: (block, rows, ctx) => {
    const title = block.title ?? '';
    if (block.days && block.by) {
      const span = block.days * DAY_MS;
      const kept = withFilters(withFilters(rows, block.where ?? {}), ctx.state.filters);
      const inside = (from: number, to: number) => kept.filter((row) => Date.parse(show(row[block.by!])) > from && Date.parse(show(row[block.by!])) <= to);
      const value = valueOf(inside(ctx.now - span, ctx.now), block.agg, block.field);

      return { kind: ResultKind.Metric, title, value, delta: change(value, valueOf(inside(ctx.now - 2 * span, ctx.now - span), block.agg, block.field)), spark: null };
    }
    const { now, before } = scope(block, rows, ctx);
    const value = valueOf(now, block.agg, block.field);
    const spark = block.by ? timeSeries(now, { by: block.by, interval: Interval.Day, agg: block.agg, field: block.field }, ctx.spans.current).series[0].values : null;

    return { kind: ResultKind.Metric, title, value, delta: before ? change(value, valueOf(before, block.agg, block.field)) : null, spark };
  },
  [BlockKind.Chart]: (block, rows, ctx) => {
    const title = block.title ?? '';
    if (block.by) {
      const { now, before } = scope(block, rows, ctx);
      const query = { by: block.by, interval: block.interval, agg: block.agg, field: block.field, group: block.group };
      const current = timeSeries(now, query, ctx.spans.current);
      const previous = before && !block.group ? timeSeries(before, query, ctx.spans.previous).series[0].values.slice(0, current.labels.length) : null;
      const series: ChartSeries[] = [...current.series, ...(previous ? [{ name: 'Previous', values: previous, dashed: true }] : [])];

      return { kind: ResultKind.Chart, title, chart: block.chart, labels: current.labels, series };
    }
    const names = block.series?.length ? block.series : [block.y!];
    const kept = scope(block, rows, ctx).now.filter((row) => names.some((name) => num(row[name]) !== null));

    return { kind: ResultKind.Chart, title, chart: block.chart, labels: kept.map((row) => show(row[block.x!])), series: names.map((name) => ({ name, values: kept.map((row) => num(row[name]) ?? 0) })) };
  },
  [BlockKind.Funnel]: (block, rows, ctx) => {
    const { now } = scope(block, rows, ctx);
    const counts = block.steps.map((label) => now.filter((row) => show(row[block.stage]) === label).length);
    const steps = block.steps.map((label, index) => ({
      label,
      count: counts[index],
      step: index === 0 ? null : counts[index - 1] ? round((counts[index] / counts[index - 1]) * PERCENT) : 0,
      overall: counts[0] ? round((counts[index] / counts[0]) * PERCENT) : 0
    }));

    return { kind: ResultKind.Funnel, title: block.title ?? '', steps };
  },
  [BlockKind.Breakdown]: (block, rows, ctx) => {
    const { now, before } = scope(block, rows, ctx);
    const groups = [...new Set(now.map((row) => show(row[block.group])))];
    const labels = block.metrics.map(metricLabel);
    const inGroup = (set: Row[], group: string) => set.filter((row) => show(row[block.group]) === group);
    const table = groups.map((group) => ({
      [block.group]: group,
      ...Object.fromEntries(block.metrics.map((metric, index) => [labels[index], valueOf(inGroup(now, group), metric.agg, metric.field)])),
      ...(before && { Change: change(valueOf(inGroup(now, group), block.metrics[0].agg, block.metrics[0].field), valueOf(inGroup(before, group), block.metrics[0].agg, block.metrics[0].field)) })
    })) as Row[];
    const ordered = sortedBy(table, block.sort ?? `${labels[0]} desc`).slice(0, block.limit);

    return { kind: ResultKind.Table, title: block.title ?? '', columns: [block.group, ...labels, ...(before ? ['Change'] : [])], rows: ordered };
  },
  [BlockKind.Cohort]: (block, rows, ctx) => {
    const { now } = scope(block, rows, ctx);
    const periods = [...new Set(now.map((row) => show(row[block.period])))].sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
    const cohorts = [...new Set(now.map((row) => show(row[block.cohort])))];
    const cell = (cohort: string, period: string) => num(now.find((row) => show(row[block.cohort]) === cohort && show(row[block.period]) === period)?.[block.value]);
    const share = (cohort: string, period: string, base: number | null) => {
      const value = cell(cohort, period);

      return base && value !== null ? Math.round((value / base) * PERCENT) : null;
    };
    const table = cohorts.map((cohort) => ({ cohort, cells: periods.map((period) => share(cohort, period, cell(cohort, periods[0]))) }));

    return { kind: ResultKind.Cohort, title: block.title ?? '', periods, rows: table };
  },
  [BlockKind.Top]: (block, rows, ctx) => {
    const { now, before } = scope(block, rows, ctx);
    const previous = before ? groupedValues(before, block.group, block.agg, block.field) : [];
    const items = groupedValues(now, block.group, block.agg, block.field, block.limit ?? TOP_DEFAULT).map((item) => ({ ...item, delta: before ? change(item.value, previous.find((p) => p.label === item.label)?.value ?? null) : null }));

    return { kind: ResultKind.Top, title: block.title ?? '', items };
  },
  [BlockKind.Donut]: (block, rows, ctx) => ({ kind: ResultKind.Donut, title: block.title ?? '', slices: groupedValues(scope(block, rows, ctx).now, block.group, block.agg, block.field, block.limit ?? TOP_DEFAULT) }),
  [BlockKind.Table]: (block, rows, ctx) => {
    const { now } = scope(block, rows, ctx);
    const ordered = block.sort ? sortedBy(now, block.sort) : now;

    return { kind: ResultKind.Table, title: block.title ?? '', columns: block.columns ?? Object.keys(now[0] ?? {}), rows: ordered.slice(0, block.limit), ...(block.rowActions && { rowActions: block.rowActions.map((one) => one.label) }), ...(block.display && { display: block.display }), ...(block.writable && { writable: { ...block.writable, types: Object.fromEntries(block.writable.columns.map((column) => [column, columnTypeOf(undefined, now, column)])) } }) };
  },
  [BlockKind.List]: (block, rows, ctx) => ({
    kind: ResultKind.List,
    title: block.title ?? '',
    items: scope(block, rows, ctx).now.slice(0, block.limit).map((row) => ({ label: show(row[block.label]), ...(block.subtitle && { subtitle: show(row[block.subtitle]) }) }))
  }),
  [BlockKind.Markdown]: async (block, _rows, ctx) => ({ kind: ResultKind.Markdown, title: block.title ?? '', text: block.text ?? (await ctx.readText(block.path ?? '')) }),
  [BlockKind.Button]: (block) => ({ kind: ResultKind.Button, title: block.title ?? '', label: block.label }),
  [BlockKind.Form]: (block) => ({ kind: ResultKind.Form, title: block.title ?? '', fields: block.fields, submit: block.submit }),
  [BlockKind.Interactive]: async (block, _rows, ctx, index) => {
    const data: Record<string, Row[]> = {};
    const errors: Record<string, string> = {};
    for (const [name, source] of Object.entries(block.sources ?? {})) {
      try {
        data[name] = (await ctx.read(source)).slice(0, INTERACTIVE_ROWS_MAX);
      } catch (error) {
        data[name] = [];
        errors[name] = (error as Error).message;
      }
    }

    return { kind: ResultKind.Interactive, key: block.id ?? `card${index}`, title: block.title ?? '', html: block.html, ...(block.css && { css: block.css }), ...(block.js && { js: block.js }), ...(block.height && { height: block.height }), data, errors };
  }
};

function reader(read: RunDeps['read']) {
  const seen = new Map<string, Promise<Row[]>>();

  return {
    read: (source: BlockSource) => {
      const key = JSON.stringify(source);
      seen.set(key, seen.get(key) ?? read(source));

      return seen.get(key)!;
    },
    loaded: async (): Promise<Row[]> => (await Promise.allSettled([...seen.values()])).flatMap((settled) => (settled.status === 'fulfilled' ? settled.value : []))
  };
}

async function runBlock(block: Block, read: (source: BlockSource) => Promise<Row[]>, ctx: Context, index: number): Promise<BlockResult> {
  const layout = { span: block.span ?? SPAN[block.kind], ...(block.section && { section: block.section }) };
  const started = ctx.clock();
  let rowCount: number | null = null;
  try {
    const rows = 'source' in block ? await read(block.source) : [];
    rowCount = 'source' in block ? rows.length : null;
    const body = await (BLOCKS[block.kind] as (b: Block, r: Row[], c: Context, i: number) => Body | Promise<Body>)(block, rows, ctx, index);

    return { ...body, ...layout, ran: { rows: rowCount, ms: ctx.clock() - started } };
  } catch (error) {
    const problem = (error as Error).message;

    return { kind: ResultKind.Error, title: block.title ?? '', problem, ...(error instanceof NeedsSecret && { waiting: true as const }), ...layout, ran: { rows: rowCount, ms: ctx.clock() - started, error: problem } };
  }
}

const optionsOf = (fields: string[], rows: Row[]): Record<string, string[]> => Object.fromEntries(fields.map((field) => [field, [...new Set(rows.flatMap((row) => (field in row ? [show(row[field])] : [])))].sort()]));

export async function runDashboard(id: string, dashboard: Dashboard, deps: RunDeps, asked?: ControlState): Promise<DashboardResult> {
  const state = asked ?? initialControls(dashboard.controls);
  const now = deps.now();
  const source = reader(deps.read);
  const ctx: Context = { state, spans: spansOf(state, now), now, readText: deps.readText, clock: deps.now, read: source.read };
  const blocks = await Promise.all(dashboard.blocks.map((block, index) => runBlock(block, source.read, ctx, index)));
  const options = optionsOf(dashboard.controls?.filters ?? [], await source.loaded());

  return { id, title: dashboard.title, description: dashboard.description, ...(dashboard.icon && { icon: dashboard.icon }), controls: dashboard.controls, state, options, blocks, at: now, ...(dashboard.page && { page: true as const, autoUpdate: dashboard.autoUpdate === true }) };
}
