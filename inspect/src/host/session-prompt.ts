import { StructureOp } from '@feega/live-edit/structure';

export enum HandoffKind {
  Style = 'style',
  Text = 'text',
  Dom = 'dom',
  Comment = 'comment'
}

export type HandoffChange = {
  at: string;
  files: string[];
  prop: string;
  was: string;
  value: string;
  kind: HandoffKind;
  selector: string;
  page: string;
  viewport: number | null;
  time: number;
};

export type HandoffView = { page: string; viewport: number | null };

export type ChangeLike = {
  at: string;
  prop: string;
  value: string;
  files?: string[];
  time?: number;
  was?: string;
  selector?: string;
  page?: string;
  viewport?: number;
  text?: { was: string; now: string };
};

export type CommentLike = { file: string; line: number; col: number; body: string; selector: string; page: string; time: number };

const TEXT_PROPS = new Set(['text', 'translation', 'seo', 'form-message']);

const DOM_PROPS = new Set<string>([...Object.values(StructureOp), 'order', 'tag', 'detach', 'page', 'go', 'link', 'image', 'icon', 'svg', 'props', 'plugin', 'library', 'discard', 'agent']);

const AT = /^(.+):(\d+):(\d+)$/;

export const kindOf = (prop: string): HandoffKind => {
  if (TEXT_PROPS.has(prop)) {
    return HandoffKind.Text;
  }
  if (DOM_PROPS.has(prop)) {
    return HandoffKind.Dom;
  }

  return HandoffKind.Style;
};

export function fromChanges(rows: ChangeLike[]): HandoffChange[] {
  return rows.map((row) => ({
    at: row.at,
    files: row.files ?? [],
    prop: row.prop,
    was: row.text?.was ?? row.was ?? '',
    value: row.text?.now ?? row.value,
    kind: kindOf(row.prop),
    selector: row.selector ?? '',
    page: row.page ?? '',
    viewport: row.viewport ?? null,
    time: row.time ?? 0
  }));
}

export function fromComments(comments: CommentLike[]): HandoffChange[] {
  return comments.map((comment) => ({
    at: `${comment.file}:${comment.line}:${comment.col}`,
    files: [comment.file],
    prop: 'comment',
    was: '',
    value: comment.body,
    kind: HandoffKind.Comment,
    selector: comment.selector,
    page: comment.page,
    viewport: null,
    time: comment.time
  }));
}

type Place = { file: string; line: number; col: number };

function locate(at: string): Place | null {
  const found = at.match(AT);
  if (!found) {
    return null;
  }

  return { file: found[1], line: Number(found[2]), col: Number(found[3]) };
}

function fileOf(change: HandoffChange): string {
  return locate(change.at)?.file ?? change.files[0] ?? change.at;
}

function earlier(a: HandoffChange, b: HandoffChange): number {
  const file = fileOf(a).localeCompare(fileOf(b));
  if (file !== 0) {
    return file;
  }
  const left = locate(a.at);
  const right = locate(b.at);
  const line = (left?.line ?? Number.MAX_SAFE_INTEGER) - (right?.line ?? Number.MAX_SAFE_INTEGER);
  if (line !== 0) {
    return line;
  }
  const col = (left?.col ?? 0) - (right?.col ?? 0);
  if (col !== 0) {
    return col;
  }

  return a.time - b.time;
}

function shiftOf(change: HandoffChange): string {
  if (change.was && change.value) {
    return `${change.was} → ${change.value}`;
  }

  return change.was || change.value;
}

function lineOf(change: HandoffChange): string {
  const bits = [`- ${locate(change.at) ? change.at : fileOf(change)}`, change.kind];
  if (change.kind !== HandoffKind.Comment) {
    bits.push(change.prop);
  }
  const shift = shiftOf(change);
  if (shift) {
    bits.push(shift);
  }
  if (change.selector) {
    bits.push(`<${change.selector}>`);
  }
  if (change.page) {
    bits.push(change.page);
  }

  return bits.join(' · ');
}

function blocks(changes: HandoffChange[]): { file: string; lines: HandoffChange[] }[] {
  const out: { file: string; lines: HandoffChange[] }[] = [];
  for (const change of [...changes].sort(earlier)) {
    const file = fileOf(change);
    const last = out.at(-1);
    if (!last || last.file !== file) {
      out.push({ file, lines: [change] });
      continue;
    }
    last.lines.push(change);
  }

  return out;
}

function touched(changes: HandoffChange[]): string[] {
  return [...new Set(changes.flatMap((change) => (change.files.length ? change.files : [fileOf(change)])))].sort();
}

export function sessionPrompt(changes: HandoffChange[], view: HandoffView): string {
  const head = ['Feega session', view.page ? `page: ${view.page}` : null, view.viewport === null ? null : `preview: ${view.viewport}px`, `changes: ${changes.length}`].filter((line): line is string => line !== null);
  const body = blocks(changes).flatMap((block) => ['', `## ${block.file}`, ...block.lines.map(lineOf)]);
  const files = touched(changes);
  const foot = files.length ? ['', `files: ${files.join(', ')}`] : [];

  return [...head, ...body, ...foot].join('\n');
}

export function promptOf(rows: ChangeLike[]): string {
  const lines = fromChanges(rows);
  const page = lines.find((line) => line.page)?.page ?? '';
  const viewport = lines.find((line) => line.viewport !== null)?.viewport ?? null;

  return sessionPrompt(lines, { page, viewport });
}
