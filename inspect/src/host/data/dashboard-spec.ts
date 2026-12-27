import { parseDisplays, type Display } from './display-spec';
import { globOf } from './markdown-glob';
import type { MdSource } from './markdown-files';
import { DEFAULT_RANGES, Interval, Range, type ControlsSpec } from './dashboard-controls';
import { FileFormat } from './data-model';
import { parseAnyAction, parseFnSource, parseFunctions, parseWritable, readsOf, type AnyAction, type FnConfig, type FnSource, type Writable } from './fn-spec';
import { parseRemote, type Remote } from './remote-spec';
import { BlockSourceKind, insideRepository } from './spec-kit';
import { GRID_COLUMNS } from './card-columns';
import { tabIconOf, type TabIcon } from './view-icon';
import { INTERACTIVE_HEIGHT, INTERACTIVE_PART_MAX, INTERACTIVE_SOURCES_MAX } from './interactive-limits';

export { BlockSourceKind };

export enum BlockKind {
  Metric = 'metric',
  Chart = 'chart',
  Funnel = 'funnel',
  Breakdown = 'breakdown',
  Cohort = 'cohort',
  Top = 'top',
  Donut = 'donut',
  Table = 'table',
  List = 'list',
  Markdown = 'markdown',
  Button = 'button',
  Form = 'form',
  Interactive = 'interactive'
}

export enum Agg {
  Count = 'count',
  Sum = 'sum',
  Avg = 'avg',
  Min = 'min',
  Max = 'max'
}

export enum ChartStyle {
  Line = 'line',
  Area = 'area',
  Bar = 'bar',
  Stacked = 'stacked',
  Grouped = 'grouped'
}

export enum Provider {
  Posthog = 'posthog',
  Plausible = 'plausible',
  Ga4 = 'ga4'
}

export type BlockSource =
  | { kind: BlockSourceKind.Collection; id: string }
  | { kind: BlockSourceKind.File; path: string; format: FileFormat.Json | FileFormat.Csv; at?: string }
  | { kind: BlockSourceKind.Flows }
  | { kind: BlockSourceKind.Checks }
  | { kind: BlockSourceKind.Analytics; provider: Provider; report: string; params?: Record<string, string> }
  | Remote
  | FnSource
  | MdSource;

export type Metric = { agg: Agg; field?: string; label?: string };
export type Where = Record<string, string>;
export type Layout = { title?: string; span?: number; section?: string };
export enum FieldType {
  Text = 'text',
  Number = 'number'
}
export type Field = { name: string; label: string; type: FieldType };
export type RowAction = { label: string; action: AnyAction };
type Data = Layout & { source: BlockSource; where?: Where };
type Grouped = { group: string; agg: Agg; field?: string; by?: string; limit?: number };

export type Block =
  | (Data & { kind: BlockKind.Metric; agg: Agg; field?: string; by?: string; days?: number })
  | (Data & { kind: BlockKind.Chart; chart: ChartStyle; x?: string; y?: string; series?: string[]; by?: string; interval: Interval; agg: Agg; field?: string; group?: string })
  | (Data & { kind: BlockKind.Funnel; stage: string; steps: string[]; by?: string })
  | (Data & { kind: BlockKind.Breakdown; group: string; metrics: Metric[]; by?: string; sort?: string; limit?: number })
  | (Data & { kind: BlockKind.Cohort; cohort: string; period: string; value: string })
  | (Data & Grouped & { kind: BlockKind.Top })
  | (Data & Grouped & { kind: BlockKind.Donut })
  | (Data & { kind: BlockKind.Table; columns?: string[]; sort?: string; limit?: number; by?: string; rowActions?: RowAction[]; writable?: Writable; display?: Record<string, Display> })
  | (Data & { kind: BlockKind.List; label: string; subtitle?: string; limit?: number })
  | (Layout & { kind: BlockKind.Markdown; text?: string; path?: string })
  | (Layout & { kind: BlockKind.Button; label: string; action: AnyAction })
  | (Layout & { kind: BlockKind.Form; fields: Field[]; submit: string; action: AnyAction })
  | (Layout & { kind: BlockKind.Interactive; id?: string; html: string; css?: string; js?: string; sources?: Record<string, BlockSource>; height?: number });

export const PAGE_KIND = 'page';

export type Dashboard = { title: string; description: string; icon?: TabIcon; controls: ControlsSpec | null; blocks: Block[]; functions?: FnConfig; page?: true; autoUpdate?: boolean };

export type ParsedDashboard = { ok: true; dashboard: Dashboard } | { ok: false; problem: string };

type Raw = Record<string, unknown>;
type Parsed<T> = { ok: true; value: T } | { ok: false; problem: string };

export { GRID_COLUMNS };
const SORT = /^[\w ]+( asc| desc)?$/;
const TABULAR = [FileFormat.Json, FileFormat.Csv];
const MIN_STEPS = 2;
const list = (values: string[]) => values.join(', ');
const AGGS = Object.values(Agg);
const KINDS = list(Object.values(BlockKind));

const good = <T>(value: T): { ok: true; value: T } => ({ ok: true, value });
const bad = (problem: string): { ok: false; problem: string } => ({ ok: false, problem });
const text = (raw: Raw, key: string) => (typeof raw[key] === 'string' && raw[key] ? (raw[key] as string) : undefined);
const count = (raw: Raw, key: string) => (Number.isInteger(raw[key]) && (raw[key] as number) > 0 ? (raw[key] as number) : undefined);
const isRecord = (value: unknown): value is Raw => value !== null && typeof value === 'object' && !Array.isArray(value);
const strings = (value: unknown) => (Array.isArray(value) && value.every((c) => typeof c === 'string') ? (value as string[]) : undefined);
const oneOf = <T extends string>(values: T[], raw: unknown): T | undefined => values.find((v) => v === raw);

export { insideRepository };

type SourceRule = (raw: Raw, at: string) => Parsed<BlockSource>;

const SOURCES: Record<BlockSourceKind, SourceRule> = {
  [BlockSourceKind.Collection]: (raw, at) => {
    const id = text(raw, 'id');

    return id ? { ok: true, value: { kind: BlockSourceKind.Collection, id } } : bad(`${at}.source.id must name a collection of the project`);
  },
  [BlockSourceKind.File]: (raw, at) => {
    const path = text(raw, 'path');
    if (!path || !insideRepository(path)) {
      return bad(`${at}.source.path must be a file inside the repository`);
    }
    const format = oneOf(TABULAR, raw.format);
    if (!format) {
      return bad(`${at}.source.format must be json or csv`);
    }
    const key = text(raw, 'at');

    return { ok: true, value: { kind: BlockSourceKind.File, path, format: format as FileFormat.Json | FileFormat.Csv, ...(key && { at: key }) } };
  },
  [BlockSourceKind.Flows]: () => ({ ok: true, value: { kind: BlockSourceKind.Flows } }),
  [BlockSourceKind.Checks]: () => ({ ok: true, value: { kind: BlockSourceKind.Checks } }),
  [BlockSourceKind.Fn]: (raw, at) => parseFnSource(raw, at),
  [BlockSourceKind.Markdown]: (raw, at) => {
    const glob = text(raw, 'glob');
    if (!glob || !globOf(glob)) {
      return bad(`${at}.source.glob must be one folder inside the repository and a file pattern, for example content/posts/*.md`);
    }

    return { ok: true, value: { kind: BlockSourceKind.Markdown, glob, ...(raw.body === true && { body: true }) } };
  },
  [BlockSourceKind.Composio]: (raw, at) => parseRemote(raw, `${at}.source`),
  [BlockSourceKind.Http]: (raw, at) => parseRemote(raw, `${at}.source`),
  [BlockSourceKind.Mcp]: (raw, at) => parseRemote(raw, `${at}.source`),
  [BlockSourceKind.Analytics]: (raw, at) => {
    const provider = oneOf(Object.values(Provider), raw.provider);
    if (!provider) {
      return bad(`${at}.source.provider must be one of ${list(Object.values(Provider))}`);
    }
    const report = text(raw, 'report');
    if (!report) {
      return bad(`${at}.source.report must name the report to read, such as events`);
    }
    const params = isRecord(raw.params) ? Object.fromEntries(Object.entries(raw.params).map(([k, v]) => [k, String(v)])) : undefined;

    return { ok: true, value: { kind: BlockSourceKind.Analytics, provider, report, ...(params && { params }) } };
  }
};

const SOURCE_KINDS = `${list(Object.values(BlockSourceKind).slice(0, -1))} or ${Object.values(BlockSourceKind).at(-1)}`;

function parseSource(raw: unknown, at: string): Parsed<BlockSource> {
  if (!isRecord(raw)) {
    return bad(`${at}.source is required: one of ${SOURCE_KINDS}`);
  }
  const kind = oneOf(Object.values(BlockSourceKind), raw.kind ?? (typeof raw.fn === 'string' ? BlockSourceKind.Fn : undefined));

  return kind ? SOURCES[kind](raw, at) : bad(`${at}.source.kind must be ${SOURCE_KINDS}`);
}

function parseWhere(raw: unknown, at: string): Parsed<Where | undefined> {
  if (raw === undefined) {
    return { ok: true, value: undefined };
  }
  if (!isRecord(raw) || !Object.values(raw).every((v) => ['string', 'number', 'boolean'].includes(typeof v))) {
    return bad(`${at}.where must map a column name to the value to keep`);
  }

  return { ok: true, value: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, String(v)])) };
}

function aggOf(raw: Raw, at: string, key = 'agg'): Parsed<{ agg: Agg; field?: string }> {
  const agg = oneOf(AGGS, raw[key]) ?? Agg.Count;
  const field = text(raw, 'field');

  return agg !== Agg.Count && !field ? bad(`${at}.field is required to ${agg}`) : { ok: true, value: { agg, field } };
}

const needs = (raw: Raw, at: string, ...keys: string[]): string | null => {
  const missing = keys.find((key) => !text(raw, key));

  return missing ? `${at}.${missing} must name a column` : null;
};

type BlockRule = (raw: Raw, at: string) => Parsed<Record<string, unknown>>;

const done = (value: Record<string, unknown>): Parsed<Record<string, unknown>> => ({ ok: true, value });
const sortOf = (raw: Raw, at: string): string | null => (text(raw, 'sort') && !SORT.test(text(raw, 'sort')!) ? `${at}.sort must be a column name, optionally followed by asc or desc` : null);

const RULES: Record<Exclude<BlockKind, BlockKind.Markdown | BlockKind.Button | BlockKind.Form | BlockKind.Interactive>, BlockRule> = {
  [BlockKind.Metric]: (raw, at) => {
    const aggregate = aggOf(raw, at);
    if (!aggregate.ok) {
      return aggregate;
    }
    const by = text(raw, 'by');
    const days = count(raw, 'days');

    return days && !by ? bad(`${at}.by must name the date column the ${days} days are counted on`) : done({ ...aggregate.value, by, days });
  },
  [BlockKind.Chart]: (raw, at) => {
    const chart = raw.chart === undefined ? ChartStyle.Line : oneOf(Object.values(ChartStyle), raw.chart);
    if (!chart) {
      return bad(`${at}.chart must be one of ${list(Object.values(ChartStyle))}`);
    }
    const x = text(raw, 'x');
    const y = text(raw, 'y');
    const series = strings(raw.series);
    const by = text(raw, 'by');
    const raws = x && (y || series?.length);
    if (!raws && !by) {
      return bad(`${at} needs x and y, the column names to draw, or by to aggregate over time`);
    }
    const aggregate = aggOf(raw, at);
    if (!aggregate.ok) {
      return aggregate;
    }
    const interval = oneOf(Object.values(Interval), raw.interval) ?? Interval.Day;

    return done({ chart, x, y, series, by, interval, ...aggregate.value, group: text(raw, 'group') });
  },
  [BlockKind.Funnel]: (raw, at) => {
    const stage = needs(raw, at, 'stage');
    const steps = strings(raw.steps);

    return stage ? bad(stage) : !steps || steps.length < MIN_STEPS ? bad(`${at}.steps needs at least two values of the stage column`) : done({ stage: text(raw, 'stage'), steps, by: text(raw, 'by') });
  },
  [BlockKind.Breakdown]: (raw, at) => {
    const group = needs(raw, at, 'group');
    const sort = sortOf(raw, at);
    if (group || sort) {
      return bad((group ?? sort)!);
    }
    const metrics: Metric[] = [];
    for (const [index, one] of (Array.isArray(raw.metrics) ? raw.metrics : [{ agg: Agg.Count }]).entries()) {
      const aggregate = isRecord(one) ? aggOf(one, `${at}.metrics[${index}]`) : bad(`${at}.metrics[${index}] must be an object`);
      if (!aggregate.ok) {
        return aggregate;
      }
      const label = isRecord(one) ? text(one, 'label') : undefined;
      metrics.push({ agg: aggregate.value.agg, ...(aggregate.value.field && { field: aggregate.value.field }), ...(label && { label }) });
    }

    return done({ group: text(raw, 'group'), metrics, by: text(raw, 'by'), sort: text(raw, 'sort'), limit: count(raw, 'limit') });
  },
  [BlockKind.Cohort]: (raw, at) => {
    const missing = needs(raw, at, 'cohort', 'period', 'value');

    return missing ? bad(missing) : done({ cohort: text(raw, 'cohort'), period: text(raw, 'period'), value: text(raw, 'value') });
  },
  [BlockKind.Top]: (raw, at) => groupedRule(raw, at),
  [BlockKind.Donut]: (raw, at) => groupedRule(raw, at),
  [BlockKind.Table]: (raw, at) => {
    if (sortOf(raw, at)) {
      return bad(sortOf(raw, at)!);
    }
    const rowActions = parseRowActions(raw.rowActions, at);
    const display = parseDisplays(raw.display, `${at}.display`);
    if (!display.ok) {
      return display;
    }

    return rowActions.ok ? done({ columns: strings(raw.columns), sort: text(raw, 'sort'), limit: count(raw, 'limit'), by: text(raw, 'by'), ...(rowActions.value && { rowActions: rowActions.value }), ...(display.value && { display: display.value }) }) : rowActions;
  },
  [BlockKind.List]: (raw, at) => (text(raw, 'label') ? done({ label: text(raw, 'label'), subtitle: text(raw, 'subtitle'), limit: count(raw, 'limit') }) : bad(`${at}.label must name the column shown on each line`))
};

const NO_ROW = { row: false, input: [] as string[] };
const BUTTON_TEXT = 'the text of the button';

function parseRowActions(raw: unknown, at: string): Parsed<RowAction[] | undefined> {
  if (raw === undefined) {
    return { ok: true, value: undefined };
  }
  if (!Array.isArray(raw)) {
    return bad(`${at}.rowActions must be a list of { label, action }`);
  }
  const actions: RowAction[] = [];
  for (const [index, one] of raw.entries()) {
    const here = `${at}.rowActions[${index}]`;
    const label = isRecord(one) ? text(one, 'label') : undefined;
    if (!label) {
      return bad(`${here}.label must be ${BUTTON_TEXT}`);
    }
    const action = parseAnyAction((one as Raw).action, `${here}.action`, { row: true, input: [] });
    if (!action.ok) {
      return action;
    }
    actions.push({ label, action: action.value });
  }

  return { ok: true, value: actions };
}

function parseButton(raw: Raw, at: string, layout: Layout): Parsed<Block> {
  const label = text(raw, 'label');
  if (!label) {
    return bad(`${at}.label must be ${BUTTON_TEXT}`);
  }
  const action = parseAnyAction(raw.action, `${at}.action`, NO_ROW);

  return action.ok ? { ok: true, value: { kind: BlockKind.Button, ...layout, label, action: action.value } } : action;
}

const FIELD_NAME = /^[A-Za-z_][\w-]{0,31}$/;
const FIELD_TYPES = Object.values(FieldType);

function parseFields(raw: unknown, at: string): Parsed<Field[]> {
  if (!Array.isArray(raw) || raw.length === 0) {
    return bad(`${at}.fields needs at least one field, as { name, label?, type? }`);
  }
  const fields: Field[] = [];
  for (const [index, one] of raw.entries()) {
    const here = `${at}.fields[${index}]`;
    const name = isRecord(one) ? text(one, 'name') : undefined;
    if (!name || !FIELD_NAME.test(name)) {
      return bad(`${here}.name must be a short word with no spaces`);
    }
    const type = (one as Raw).type === undefined ? FieldType.Text : oneOf(FIELD_TYPES, (one as Raw).type);
    if (!type) {
      return bad(`${here}.type must be one of ${list(FIELD_TYPES)}`);
    }
    fields.push({ name, label: text(one as Raw, 'label') ?? name, type });
  }

  return { ok: true, value: fields };
}

function parseForm(raw: Raw, at: string, layout: Layout): Parsed<Block> {
  const fields = parseFields(raw.fields, at);
  if (!fields.ok) {
    return fields;
  }
  const action = parseAnyAction(raw.action, `${at}.action`, { row: false, input: fields.value.map((field) => field.name) });

  return action.ok ? { ok: true, value: { kind: BlockKind.Form, ...layout, fields: fields.value, submit: text(raw, 'submit') ?? 'Submit', action: action.value } } : action;
}

function groupedRule(raw: Raw, at: string): Parsed<Record<string, unknown>> {
  const group = needs(raw, at, 'group');
  const aggregate = aggOf(raw, at);
  if (group) {
    return bad(group);
  }

  return aggregate.ok ? done({ group: text(raw, 'group'), ...aggregate.value, by: text(raw, 'by'), limit: count(raw, 'limit') }) : aggregate;
}

function parseLayout(raw: Raw, at: string): Parsed<Layout> {
  const span = raw.span;
  if (span !== undefined && !(Number.isInteger(span) && (span as number) >= 1 && (span as number) <= GRID_COLUMNS)) {
    return bad(`${at}.span must be a whole number from 1 to ${GRID_COLUMNS}`);
  }

  return { ok: true, value: { title: text(raw, 'title'), span: span as number | undefined, section: text(raw, 'section') } };
}

function parseMarkdown(raw: Raw, at: string, layout: Layout): Parsed<Block> {
  const body = text(raw, 'text');
  const path = text(raw, 'path');
  if (!body && !path) {
    return bad(`${at} needs text or path`);
  }
  if (path && !insideRepository(path)) {
    return bad(`${at}.path must be a file inside the repository`);
  }

  return { ok: true, value: { kind: BlockKind.Markdown, ...layout, text: body, path } };
}

const SOURCE_NAME = /^[A-Za-z_]\w{0,31}$/;
const FROM_THE_NETWORK = /<script[^>]*\ssrc\s*=|<link\b|@import|<iframe|<object|<embed|url\(\s*["']?(https?:)?\/\//i;

function parseInteractiveSources(raw: unknown, at: string): Parsed<Record<string, BlockSource> | undefined> {
  if (raw === undefined) {
    return { ok: true, value: undefined };
  }
  const names = isRecord(raw) ? Object.keys(raw) : [];
  if (!isRecord(raw) || names.length > INTERACTIVE_SOURCES_MAX || !names.every((name) => SOURCE_NAME.test(name))) {
    return bad(`${at}.sources names must be short words, for example plans`);
  }
  const sources: Record<string, BlockSource> = {};
  for (const name of names) {
    const one = parseSource({ ...(raw[name] as Raw) }, at);
    if (!one.ok) {
      return bad(`${at}.sources.${name}: ${one.problem}`);
    }
    sources[name] = one.value;
  }

  return { ok: true, value: names.length ? sources : undefined };
}

function parseInteractive(raw: Raw, at: string, layout: Layout): Parsed<Block> {
  const [html, css, js] = ['html', 'css', 'js'].map((key) => text(raw, key));
  if (!html) {
    return bad(`${at}.html must be the markup of the card`);
  }
  if ([html, css, js].some((part) => (part?.length ?? 0) > INTERACTIVE_PART_MAX)) {
    return bad(`${at} html, css and js are each at most ${INTERACTIVE_PART_MAX} characters`);
  }
  if ([html, css].some((part) => part && FROM_THE_NETWORK.test(part))) {
    return bad(`${at} cannot load a script, a stylesheet or a frame from outside. Put it inline, and read data through sources`);
  }
  const sources = parseInteractiveSources(raw.sources, at);
  if (!sources.ok) {
    return sources;
  }
  const height = raw.height;
  if (height !== undefined && !(Number.isInteger(height) && (height as number) >= INTERACTIVE_HEIGHT.min && (height as number) <= INTERACTIVE_HEIGHT.max)) {
    return bad(`${at}.height must be a whole number from ${INTERACTIVE_HEIGHT.min} to ${INTERACTIVE_HEIGHT.max}`);
  }

  const key = text(raw, 'id');
  if (key && !SOURCE_NAME.test(key)) {
    return bad(`${at}.id must be a short word, for example calc`);
  }

  return { ok: true, value: { kind: BlockKind.Interactive, ...layout, ...(key && { id: key }), html, ...(css && { css }), ...(js && { js }), ...(sources.value && { sources: sources.value }), ...(height !== undefined && { height: height as number }) } };
}

function parseBlock(raw: unknown, index: number): Parsed<Block> {
  const at = `blocks[${index}]`;
  if (!isRecord(raw)) {
    return bad(`${at} must be an object`);
  }
  const kind = oneOf(Object.values(BlockKind), raw.kind);
  if (!kind) {
    return bad(`${at}.kind must be one of ${KINDS}`);
  }
  const layout = parseLayout(raw, at);
  if (!layout.ok) {
    return layout;
  }
  if (kind === BlockKind.Markdown) {
    return parseMarkdown(raw, at, layout.value);
  }
  if (kind === BlockKind.Interactive) {
    return parseInteractive(raw, at, layout.value);
  }
  if (kind === BlockKind.Button) {
    return parseButton(raw, at, layout.value);
  }
  if (kind === BlockKind.Form) {
    return parseForm(raw, at, layout.value);
  }
  const source = parseSource(raw.source, at);
  if (!source.ok) {
    return source;
  }
  const where = parseWhere(raw.where, at);
  if (!where.ok) {
    return where;
  }
  const rule = RULES[kind](raw, at);
  const writable = kind === BlockKind.Table ? parseWritable(raw.writable, at, source.value) : good(undefined);
  if (!writable.ok) {
    return writable;
  }

  return rule.ok ? { ok: true, value: { kind, ...layout.value, source: source.value, where: where.value, ...rule.value, ...(writable.value && { writable: writable.value }) } as Block } : rule;
}

function parseControls(raw: unknown): Parsed<ControlsSpec | null> {
  if (!isRecord(raw)) {
    return { ok: true, value: null };
  }
  const ranges = Array.isArray(raw.ranges) ? raw.ranges.flatMap((r) => oneOf(Object.values(Range), r) ?? []) : DEFAULT_RANGES;
  const range = oneOf(Object.values(Range), raw.range) ?? (ranges.includes(Range.Month) ? Range.Month : ranges[0]);
  if (!ranges.includes(range)) {
    return bad(`controls.range must be one of the ranges offered: ${list(ranges)}`);
  }

  return { ok: true, value: { ranges, range, compare: raw.compare === true, filters: strings(raw.filters) ?? [] } };
}

export function parseDashboard(textual: string): ParsedDashboard {
  let raw: unknown;
  try {
    raw = JSON.parse(textual);
  } catch {
    return bad('The file is not valid JSON');
  }
  if (!isRecord(raw) || typeof raw.title !== 'string' || !raw.title.trim()) {
    return bad('title is required');
  }
  if (!Array.isArray(raw.blocks) || raw.blocks.length === 0) {
    return bad('blocks needs at least one block');
  }
  if (raw.kind !== undefined && raw.kind !== PAGE_KIND) {
    return bad(`kind must be ${PAGE_KIND}, or left out for a dashboard`);
  }
  const controls = parseControls(raw.controls);
  if (!controls.ok) {
    return controls;
  }
  const functions = parseFunctions(raw.functions);
  if (!functions.ok) {
    return functions;
  }
  const blocks: Block[] = [];
  for (const [index, one] of raw.blocks.entries()) {
    const parsed = parseBlock(one, index);
    if (!parsed.ok) {
      return parsed;
    }
    blocks.push(parsed.value);
  }
  const unread = blocks.findIndex((block) => 'source' in block && block.source.kind === BlockSourceKind.Fn && !readsOf(functions.value).has(block.source.fn));
  if (unread >= 0) {
    return bad(`blocks[${unread}].source.fn must be list or named in functions.read. Only read functions load data`);
  }

  return { ok: true, dashboard: { title: raw.title.trim(), description: typeof raw.description === 'string' ? raw.description : '', ...(tabIconOf(raw.icon) && { icon: tabIconOf(raw.icon) }), controls: controls.value, blocks, ...(functions.value && { functions: functions.value }), ...(raw.kind === PAGE_KIND && { page: true as const, autoUpdate: raw.autoUpdate === true }) } };
}

export const isDashboardText = (textual: string): boolean => {
  try {
    const raw = JSON.parse(textual) as unknown;

    return isRecord(raw) && Array.isArray(raw.blocks);
  } catch {
    return false;
  }
};
