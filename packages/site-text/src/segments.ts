import { flatDecoded } from './flat';
import { Extraction, SegmentKind, extractionOf } from './kinds';

export type Segment = { start: number; end: number; text: string; kind: SegmentKind; quote: string };

type Collector = (code: string) => Segment[];

const RAW_BLOCK = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi;
const MARKUP_TEXT = />([^<>]+)</g;
const STRING_LITERAL = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
const JSON_STRING = /"((?:\\.|[^"\\])*)"/g;
const NOT_LITERAL = /[{}]/;
const TEMPLATE_HOLE = /\$\{/;
const ESCAPE_BEYOND_QUOTE = /\\[^'"`\\]/;
const BEFORE_ATTRIBUTE = /\w=$/;
const BEFORE_MODULE = /(?:\bfrom|\bimport|\brequire\(|\bimport\()\s*$/;
const LOOKBACK = 24;
const MARKDOWN_MARKERS = /^(\s*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s*))*/;
const INLINE_SYNTAX = /[*_`[\]<>]/;
const FRONT_MATTER_FENCE = '---';
const YAML_LINE = /^(\s*[\w-]+:\s*)(?:(["'])(.*)\2|([^"'\s#].*?))\s*$/;

const maskBlocks = (html: string) => html.replace(RAW_BLOCK, (block) => ' '.repeat(block.length));

function trimmedSpan(raw: string, offset: number) {
  const lead = raw.length - raw.trimStart().length;

  return { start: offset + lead, end: offset + raw.trimEnd().length };
}

function markup(code: string): Segment[] {
  const out: Segment[] = [];
  for (const found of maskBlocks(code).matchAll(MARKUP_TEXT)) {
    const raw = found[1];
    if (!raw.trim() || NOT_LITERAL.test(raw)) {
      continue;
    }
    const { start, end } = trimmedSpan(raw, found.index! + 1);
    out.push({ start, end, text: flatDecoded(raw), kind: SegmentKind.Markup, quote: '' });
  }

  return out;
}

function strings(code: string): Segment[] {
  const out: Segment[] = [];
  for (const found of code.matchAll(STRING_LITERAL)) {
    const [, quote, body] = found;
    const before = code.slice(Math.max(0, found.index! - LOOKBACK), found.index!);
    const dynamic = ESCAPE_BEYOND_QUOTE.test(body) || (quote === '`' && TEMPLATE_HOLE.test(body));
    if (!body.trim() || dynamic || BEFORE_ATTRIBUTE.test(before) || BEFORE_MODULE.test(before)) {
      continue;
    }
    const start = found.index! + 1;
    out.push({ start, end: start + body.length, text: flatDecoded(body.replace(/\\(.)/g, '$1')), kind: SegmentKind.Quoted, quote });
  }

  return out;
}

function json(code: string): Segment[] {
  const out: Segment[] = [];
  for (const found of code.matchAll(JSON_STRING)) {
    const after = code.slice(found.index! + found[0].length);
    if (/^\s*:/.test(after)) {
      continue;
    }
    try {
      const value: string = JSON.parse(found[0]);
      out.push({ start: found.index! + 1, end: found.index! + found[0].length - 1, text: flatDecoded(value), kind: SegmentKind.Json, quote: '"' });
    } catch {
      continue;
    }
  }

  return out;
}

function yamlSegment(line: string, offset: number): Segment | null {
  const found = YAML_LINE.exec(line);
  if (!found) {
    return null;
  }
  const quote = found[2] ?? '';
  const value = found[3] ?? found[4];
  const start = offset + found[1].length + quote.length;

  return { start, end: start + value.length, text: flatDecoded(value), kind: quote ? SegmentKind.YamlQuoted : SegmentKind.YamlPlain, quote };
}

function markdownSegment(line: string, offset: number): Segment | null {
  const marker = MARKDOWN_MARKERS.exec(line)![0].length;
  const body = line.slice(marker);
  if (!body.trim() || INLINE_SYNTAX.test(body)) {
    return null;
  }
  const { start, end } = trimmedSpan(body, offset + marker);

  return { start, end, text: flatDecoded(body), kind: SegmentKind.Markdown, quote: '' };
}

function markdown(code: string): Segment[] {
  const out: Segment[] = [];
  let offset = 0;
  let inFront = false;
  let seenLines = 0;
  for (const line of code.split('\n')) {
    const fence = line.trim() === FRONT_MATTER_FENCE;
    if (fence && (inFront || seenLines === 0)) {
      inFront = !inFront;
    } else {
      const segment = inFront ? yamlSegment(line, offset) : markdownSegment(line, offset);
      if (segment) {
        out.push(segment);
      }
    }
    offset += line.length + 1;
    seenLines += 1;
  }

  return out;
}

const COLLECTORS: Record<Extraction, Collector[]> = {
  [Extraction.MarkupOnly]: [markup],
  [Extraction.MarkupAndStrings]: [markup, strings],
  [Extraction.JsonOnly]: [json],
  [Extraction.MarkdownOnly]: [markdown]
};

export function segmentsOf(path: string, code: string): Segment[] {
  const extraction = extractionOf(path);
  if (!extraction) {
    return [];
  }

  return COLLECTORS[extraction].flatMap((collect) => collect(code)).sort((a, b) => a.start - b.start);
}
