import { ChartType, FileFormat } from './data-model';

export enum BlockKind {
  Metric = 'metric',
  Chart = 'chart',
  Table = 'table',
  List = 'list',
  Markdown = 'markdown'
}

export enum Agg {
  Count = 'count',
  Sum = 'sum',
  Avg = 'avg',
  Min = 'min',
  Max = 'max'
}

export enum BlockSourceKind {
  Collection = 'collection',
  File = 'file'
}

export type BlockSource = { kind: BlockSourceKind.Collection; id: string } | { kind: BlockSourceKind.File; path: string; format: FileFormat.Json | FileFormat.Csv; at?: string };

export type Block =
  | { kind: BlockKind.Metric; title?: string; source: BlockSource; agg: Agg; field?: string; by?: string; days?: number }
  | { kind: BlockKind.Chart; title?: string; source: BlockSource; x: string; y: string; chart: ChartType }
  | { kind: BlockKind.Table; title?: string; source: BlockSource; columns?: string[]; sort?: string; limit?: number }
  | { kind: BlockKind.List; title?: string; source: BlockSource; label: string; subtitle?: string; limit?: number }
  | { kind: BlockKind.Markdown; title?: string; text?: string; path?: string };

export type Dashboard = { title: string; description: string; blocks: Block[] };

export type ParsedDashboard = { ok: true; dashboard: Dashboard } | { ok: false; problem: string };

type Raw = Record<string, unknown>;
type Parsed<T> = { ok: true; value: T } | { ok: false; problem: string };

const SORT = /^\w+( asc| desc)?$/;
const KINDS = Object.values(BlockKind).join(', ');
const TABULAR = [FileFormat.Json, FileFormat.Csv];

const bad = (problem: string): { ok: false; problem: string } => ({ ok: false, problem });
const text = (raw: Raw, key: string) => (typeof raw[key] === 'string' && raw[key] ? (raw[key] as string) : undefined);
const count = (raw: Raw, key: string) => (Number.isInteger(raw[key]) && (raw[key] as number) > 0 ? (raw[key] as number) : undefined);
const isRecord = (value: unknown): value is Raw => value !== null && typeof value === 'object' && !Array.isArray(value);

const ABSOLUTE = /^([\\/]|[A-Za-z]:)/;

export const insideRepository = (path: string) => !ABSOLUTE.test(path) && !path.split(/[\\/]/).includes('..');

function parseSource(raw: unknown, at: string): Parsed<BlockSource> {
  if (!isRecord(raw)) {
    return bad(`${at}.source is required: a project collection or a json or csv file`);
  }
  if (raw.kind === BlockSourceKind.Collection) {
    const id = text(raw, 'id');

    return id ? { ok: true, value: { kind: BlockSourceKind.Collection, id } } : bad(`${at}.source.id must name a collection of the project`);
  }
  if (raw.kind !== BlockSourceKind.File) {
    return bad(`${at}.source.kind must be collection or file`);
  }
  const path = text(raw, 'path');
  if (!path || !insideRepository(path)) {
    return bad(`${at}.source.path must be a file inside the repository`);
  }
  const format = TABULAR.find((f) => f === raw.format);
  if (!format) {
    return bad(`${at}.source.format must be json or csv`);
  }
  const key = text(raw, 'at');

  return { ok: true, value: { kind: BlockSourceKind.File, path, format: format as FileFormat.Json | FileFormat.Csv, ...(key && { at: key }) } };
}

type BlockRule = (raw: Raw, source: BlockSource, at: string) => Parsed<Block>;

const BLOCKS: Record<Exclude<BlockKind, BlockKind.Markdown>, BlockRule> = {
  [BlockKind.Metric]: (raw, source, at) => {
    const agg = Object.values(Agg).find((a) => a === raw.agg) ?? Agg.Count;
    const field = text(raw, 'field');
    const by = text(raw, 'by');
    const days = count(raw, 'days');
    if (agg !== Agg.Count && !field) {
      return bad(`${at}.field is required to ${agg}`);
    }
    if (days && !by) {
      return bad(`${at}.by must name the date column the ${days} days are counted on`);
    }

    return { ok: true, value: { kind: BlockKind.Metric, title: text(raw, 'title'), source, agg, field, by, days } };
  },
  [BlockKind.Chart]: (raw, source, at) => {
    const x = text(raw, 'x');
    const y = text(raw, 'y');
    if (!x || !y) {
      return bad(`${at} needs x and y, the column names to draw`);
    }
    const chart = Object.values(ChartType).find((c) => c === raw.chart) ?? ChartType.Line;

    return { ok: true, value: { kind: BlockKind.Chart, title: text(raw, 'title'), source, x, y, chart } };
  },
  [BlockKind.Table]: (raw, source, at) => {
    const sort = text(raw, 'sort');
    if (sort && !SORT.test(sort)) {
      return bad(`${at}.sort must be a column name, optionally followed by asc or desc`);
    }
    const columns = Array.isArray(raw.columns) && raw.columns.every((c) => typeof c === 'string') ? (raw.columns as string[]) : undefined;

    return { ok: true, value: { kind: BlockKind.Table, title: text(raw, 'title'), source, columns, sort, limit: count(raw, 'limit') } };
  },
  [BlockKind.List]: (raw, source, at) => {
    const label = text(raw, 'label');
    if (!label) {
      return bad(`${at}.label must name the column shown on each line`);
    }

    return { ok: true, value: { kind: BlockKind.List, title: text(raw, 'title'), source, label, subtitle: text(raw, 'subtitle'), limit: count(raw, 'limit') } };
  }
};

function parseMarkdown(raw: Raw, at: string): Parsed<Block> {
  const body = text(raw, 'text');
  const path = text(raw, 'path');
  if (!body && !path) {
    return bad(`${at} needs text or path`);
  }
  if (path && !insideRepository(path)) {
    return bad(`${at}.path must be a file inside the repository`);
  }

  return { ok: true, value: { kind: BlockKind.Markdown, title: text(raw, 'title'), text: body, path } };
}

function parseBlock(raw: unknown, index: number): Parsed<Block> {
  const at = `blocks[${index}]`;
  if (!isRecord(raw)) {
    return bad(`${at} must be an object`);
  }
  const kind = Object.values(BlockKind).find((k) => k === raw.kind);
  if (!kind) {
    return bad(`${at}.kind must be one of ${KINDS}`);
  }
  if (kind === BlockKind.Markdown) {
    return parseMarkdown(raw, at);
  }
  const source = parseSource(raw.source, at);
  if (!source.ok) {
    return source;
  }

  return BLOCKS[kind](raw, source.value, at);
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
  const blocks: Block[] = [];
  for (const [index, one] of raw.blocks.entries()) {
    const parsed = parseBlock(one, index);
    if (!parsed.ok) {
      return parsed;
    }
    blocks.push(parsed.value);
  }

  return { ok: true, dashboard: { title: raw.title.trim(), description: typeof raw.description === 'string' ? raw.description : '', blocks } };
}

export const isDashboardText = (textual: string): boolean => {
  try {
    const raw = JSON.parse(textual) as unknown;

    return isRecord(raw) && Array.isArray(raw.blocks);
  } catch {
    return false;
  }
};
