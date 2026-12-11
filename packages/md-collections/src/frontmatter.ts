import type { Cell, Opaque, Row, Value } from './types';
import { isOpaque, isRows } from './types';

enum Style {
  Plain = 'plain',
  Double = 'double',
  Single = 'single',
  Flow = 'flow',
  Block = 'block',
  Literal = 'literal',
  Folded = 'folded'
}

type Item = { key: string | null; lines: string[] };

type Split = { open: string; head: string; close: string; body: string };

const FENCE = /^(---[ \t]*\r?\n)((?:[\s\S]*?\r?\n)?)(---[ \t]*(?:\r?\n|$))/;
const KEY_LINE = /^([A-Za-z_$][\w$ .-]*?|"[^"\n]*"|'[^'\n]*')[ \t]*:(?:[ \t]+(.*?))?[ \t]*\r?\n?$/;
const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
const RESERVED = /^(true|false|null|~|yes|no|on|off)$/i;
const SPECIAL_START = /^[-?:,[\]{}#&*!|>'"%@`]/;
const DEFAULT_INDENT = '  ';
const DASH_LINE = /^([ \t]*)-([ \t]+)(.*?)\r?\n?$/;
const OBJECT_ITEM = /^\s*-\s+(?:"[^"\n]*"|'[^'\n]*'|[\w$.-]+)\s*:(?:\s|$)/;
const NESTED_START = /^[[{|>]/;
const CRLF = '\r\n';
const LF = '\n';

function split(text: string): Split | null {
  const found = FENCE.exec(text);

  return found ? { open: found[1], head: found[2], close: found[3], body: text.slice(found[0].length) } : null;
}

const eolOf = (text: string): string => (text.includes(CRLF) ? CRLF : LF);

const stripEol = (line: string): string => line.replace(/\r?\n$/, '');

function itemsOf(head: string): Item[] {
  const items: Item[] = [];

  for (const line of head.split(/(?<=\n)/).filter((one) => one !== '')) {
    const key = KEY_LINE.exec(line);
    const last = items[items.length - 1];

    if (key) {
      items.push({ key: key[1].replace(/^["']|["']$/g, ''), lines: [line] });
      continue;
    }

    const standalone = /^\s*(#.*)?\r?\n?$/.test(line) && !/^[ \t]/.test(line);
    if (standalone || !last || last.key === null) {
      items.push({ key: null, lines: [line] });
      continue;
    }

    last.lines.push(line);
  }

  return items;
}

const restOf = (item: Item): string => {
  const found = KEY_LINE.exec(item.lines[0]);

  return (found?.[2] ?? '').trim();
};

const dedent = (lines: string[]): string[] => {
  const indents = lines.filter((line) => line.trim() !== '').map((line) => /^[ \t]*/.exec(line)![0].length);
  const cut = indents.length > 0 ? Math.min(...indents) : 0;

  return lines.map((line) => stripEol(line).slice(cut));
};

function unquote(raw: string): { text: string; style: Style } {
  if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
    return { text: raw.slice(1, -1).replace(/\\(["\\nt])/g, (_, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c)), style: Style.Double };
  }
  if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) {
    return { text: raw.slice(1, -1).replace(/''/g, "'"), style: Style.Single };
  }

  return { text: raw.replace(/\s+#.*$/, ''), style: Style.Plain };
}

function scalarOf(raw: string): Value {
  const { text, style } = unquote(raw.trim());
  if (style !== Style.Plain) {
    return text;
  }
  if (text === '' || text === '~' || text === 'null') {
    return null;
  }
  if (text === 'true' || text === 'false') {
    return text === 'true';
  }

  return NUMBER.test(text) ? Number(text) : text;
}

function flowItems(raw: string): string[] {
  const inner = raw.trim().replace(/^\[/, '').replace(/\]$/, '');
  const out: string[] = [];
  let current = '';
  let quote = '';

  for (const char of inner) {
    if (quote) {
      current += char;
      quote = char === quote ? '' : quote;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === ',') {
      out.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  out.push(current);

  return out.map((one) => one.trim()).filter((one) => one !== '').map((one) => unquote(one).text);
}

function styleOf(item: Item | undefined): Style {
  if (!item) {
    return Style.Plain;
  }
  const rest = restOf(item);
  if (rest.startsWith('[')) {
    return Style.Flow;
  }
  if (rest.startsWith('|')) {
    return Style.Literal;
  }
  if (rest.startsWith('>')) {
    return Style.Folded;
  }
  if (rest === '' && item.lines.slice(1).some((line) => /^\s*-\s/.test(line))) {
    return Style.Block;
  }

  return rest.startsWith('"') ? Style.Double : rest.startsWith("'") ? Style.Single : Style.Plain;
}

type Chunk = { row: Row; lines: string[] };

function cellsOf(lines: string[], column: number): Row | null {
  const row: Row = {};

  for (const [at, line] of lines.entries()) {
    const text = stripEol(line);
    const lead = /^[ \t]*/.exec(text)![0].length;
    const content = at === 0 ? text.replace(/^\s*-\s+/, '') : text.slice(column);
    const found = KEY_LINE.exec(content);
    const rest = found?.[2]?.trim() ?? '';
    if (!found || (at > 0 && lead !== column) || NESTED_START.test(rest)) {
      return null;
    }
    row[found[1].replace(/^["']|["']$/g, '')] = scalarOf(rest) as Cell;
  }

  return row;
}

function rowsOf(item: Item): Chunk[] | null {
  const lines = item.lines.slice(1).filter((line) => line.trim() !== '');
  const first = DASH_LINE.exec(lines[0] ?? '');
  if (!first || !OBJECT_ITEM.test(lines[0])) {
    return null;
  }
  const column = first[1].length + 1 + first[2].length;
  const groups: string[][] = [];

  for (const line of lines) {
    const dash = DASH_LINE.exec(line);
    if (dash && dash[1].length === first[1].length) {
      groups.push([line]);
      continue;
    }
    groups[groups.length - 1].push(line);
  }

  const chunks: Chunk[] = [];
  for (const group of groups) {
    const row = cellsOf(group, column);
    if (!row) {
      return null;
    }
    chunks.push({ row, lines: group });
  }

  return chunks;
}

function valueOf(item: Item): Value {
  const rest = restOf(item);
  const tail = item.lines.slice(1);
  const style = styleOf(item);

  if (style === Style.Literal || style === Style.Folded) {
    const lines = dedent(tail).filter((line, at, all) => line !== '' || at < all.length - 1);
    const text = style === Style.Literal ? lines.join(LF) : lines.join(' ');

    return text.replace(/\s+$/, '');
  }
  if (style === Style.Flow) {
    return flowItems([rest, ...tail.map((line) => line.trim())].join(' '));
  }
  if (style === Style.Block && OBJECT_ITEM.test(tail.find((line) => /^\s*-\s/.test(line)) ?? '')) {
    const chunks = rowsOf(item);

    return chunks ? chunks.map((one) => one.row) : { raw: dedent(tail).join(LF).replace(/\s+$/, '') };
  }
  if (style === Style.Block) {
    return dedent(tail).filter((line) => /^\s*-\s/.test(line)).map((line) => scalarOf(line.replace(/^\s*-\s+/, '')) as string).map(String);
  }
  if (rest === '' && tail.some((line) => line.trim() !== '')) {
    const raw: Opaque = { raw: dedent(tail).join(LF).replace(/\s+$/, '') };

    return raw;
  }
  if (rest.startsWith('{')) {
    return { raw: rest };
  }
  if (tail.length > 0) {
    return unquote([rest, ...tail.map((line) => line.trim())].join(' ')).text;
  }

  return scalarOf(rest);
}

export function fieldsOf(text: string): Record<string, Value> {
  const parts = split(text);
  if (!parts) {
    return {};
  }

  return Object.fromEntries(itemsOf(parts.head).filter((item) => item.key !== null).map((item) => [item.key!, valueOf(item)]));
}

export function bodyOf(text: string): string {
  return split(text)?.body ?? text;
}

export function withBody(text: string, body: string): string {
  const parts = split(text);

  return parts ? parts.open + parts.head + parts.close + body : body;
}

function needsQuote(text: string): boolean {
  return text === '' || /^\s|\s$/.test(text) || RESERVED.test(text) || NUMBER.test(text) || SPECIAL_START.test(text) || /:(\s|$)|\s#|\n/.test(text);
}

function scalarText(value: string | number | boolean | null, style: Style): string {
  if (value === null) {
    return 'null';
  }
  if (typeof value !== 'string') {
    return String(value);
  }
  if (style === Style.Single && !value.includes(LF)) {
    return `'${value.replace(/'/g, "''")}'`;
  }
  if (style === Style.Double || needsQuote(value)) {
    return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
  }

  return value;
}

const itemStyle = (item: Item | undefined): Style => {
  const rest = item ? restOf(item) : '';
  const first = rest.startsWith('[') ? rest.slice(1).trimStart()[0] : (rest.match(/^\s*-\s+(["'])?/m) ?? [])[1];

  return first === '"' ? Style.Double : first === "'" ? Style.Single : Style.Plain;
};

function blockLines(item: Item | undefined, key: string, values: string[], eol: string): string[] {
  const dash = item?.lines.find((line) => /^\s*-\s/.test(line));
  const indent = dash ? /^[ \t]*/.exec(dash)![0] : DEFAULT_INDENT;
  const style = itemStyle(item) === Style.Plain ? Style.Plain : itemStyle(item);

  return [`${key}:${eol}`, ...values.map((one) => `${indent}- ${scalarText(one, style)}${eol}`)];
}

function rowStyle(chunks: Chunk[] | null): Style {
  const value = chunks?.[0] ? (KEY_LINE.exec(stripEol(chunks[0].lines[0]).replace(/^\s*-\s+/, ''))?.[2] ?? '').trim() : '"';

  return value.startsWith("'") ? Style.Single : value.startsWith('"') || value === '' ? Style.Double : Style.Plain;
}

function rowLines(prior: Item | undefined, key: string, rows: Row[], eol: string): string[] {
  const chunks = prior ? rowsOf(prior) : null;
  const dash = prior?.lines.slice(1).map((line) => DASH_LINE.exec(line)).find((found) => found !== null);
  const indent = dash ? dash[1] : DEFAULT_INDENT;
  const gap = dash ? dash[2] : ' ';
  const style = rowStyle(chunks);
  const free = [...(chunks ?? [])];

  const lines = rows.flatMap((row) => {
    const same = free.findIndex((one) => JSON.stringify(one.row) === JSON.stringify(row));
    if (same >= 0) {
      return free.splice(same, 1)[0].lines.map((line) => (/\n$/.test(line) ? line : `${line}${eol}`));
    }

    return Object.entries(row).map(([name, cell], at) => `${at === 0 ? `${indent}-${gap}` : `${indent}${' '.repeat(gap.length + 1)}`}${name}: ${scalarText(cell, style)}${eol}`);
  });

  return [`${key}:${eol}`, ...lines];
}

function linesOf(key: string, value: Exclude<Value, Opaque>, prior: Item | undefined, eol: string): string[] {
  const before = styleOf(prior);

  if (isRows(value)) {
    return rowLines(prior, key, value, eol);
  }

  if (Array.isArray(value)) {
    if (before === Style.Block) {
      return blockLines(prior, key, value, eol);
    }
    const style = itemStyle(prior);

    const inFlow = (one: string) => scalarText(one, /[,[\]]/.test(one) ? Style.Double : style);

    return [`${key}: [${value.map(inFlow).join(', ')}]${eol}`];
  }
  if (typeof value === 'string' && (before === Style.Literal || before === Style.Folded)) {
    const indent = prior!.lines.slice(1).find((line) => line.trim() !== '')?.match(/^[ \t]*/)?.[0] ?? DEFAULT_INDENT;
    const marker = restOf(prior!);

    return [`${key}: ${marker}${eol}`, ...value.split(LF).map((line) => `${indent}${line}${eol}`)];
  }

  return [`${key}: ${scalarText(value, before === Style.Single || before === Style.Double ? before : Style.Plain)}${eol}`];
}

const same = (a: Value | undefined, b: Value): boolean => JSON.stringify(a) === JSON.stringify(b);

export function setField(text: string, key: string, value: Exclude<Value, Opaque>): string {
  const eol = eolOf(text);
  const parts = split(text);

  if (!parts) {
    const fresh = linesOf(key, value, undefined, eol).join('');

    return `---${eol}${fresh}---${eol}${eol}${text}`;
  }

  const items = itemsOf(parts.head);
  const at = items.findIndex((item) => item.key === key);
  const prior = items[at];
  if (prior && same(valueOf(prior), value)) {
    return text;
  }

  const fresh = linesOf(key, value, prior, eol);
  if (at >= 0) {
    items[at] = { key, lines: fresh };
  } else {
    const tail = items[items.length - 1];
    if (tail && !/\n$/.test(tail.lines[tail.lines.length - 1])) {
      tail.lines[tail.lines.length - 1] += eol;
    }
    items.push({ key, lines: fresh });
  }

  return parts.open + items.flatMap((item) => item.lines).join('') + parts.close + parts.body;
}

export function removeField(text: string, key: string): string {
  const parts = split(text);
  if (!parts) {
    return text;
  }
  const kept = itemsOf(parts.head).filter((item) => item.key !== key);

  return parts.open + kept.flatMap((item) => item.lines).join('') + parts.close + parts.body;
}

export { isOpaque };
