export enum BlockKind {
  Paragraph = 'paragraph',
  Heading = 'heading',
  List = 'list',
  Quote = 'quote',
  Code = 'code',
  Image = 'image',
  Rule = 'rule',
  Locked = 'locked'
}

export type Block = { kind: BlockKind; source: string; gap: string; level?: number };

export type Body = { lead: string; blocks: Block[] };

const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^[ \t]*(```|~~~)/;
const RULE = /^[ \t]{0,3}((\*[ \t]*){3,}|(-[ \t]*){3,}|(_[ \t]*){3,})$/;
const IMAGE = /^!\[[^\]]*\]\([^)]*\)[ \t]*$/;
const QUOTE = /^[ \t]{0,3}>/;
const LIST_ITEM = /^[ \t]*([-*+]|\d+[.)])[ \t]+/;
const ESM = /^(import|export)\s/;
const TAG_OPEN = /^<([A-Za-z][\w.:-]*)(\s|>|\/>|$)/;
const EXPRESSION = /^\{/;
const COMMENT_OPEN = /^<!--/;
const TABLE_RULE = /^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/;
const LINK_DEFINITION = /^\[[^\]]+\]:\s/;
const INDENTED = /^[ \t]+\S/;
const QUOTE_MARKER = /^[ \t]{0,3}>[ \t]?/;

const isBlank = (line: string): boolean => line.trim() === '';

const bare = (line: string): string => line.replace(/\r?\n$/, '');

function tagDepth(line: string, name: string): number {
  const escaped = name.replace(/[.]/g, '\\.');
  const opens = [...line.matchAll(new RegExp(`<${escaped}(?=[\\s>/])`, 'g'))].length;
  const closes = [...line.matchAll(new RegExp(`</${escaped}\\s*>`, 'g'))].length;
  const selfClosing = [...line.matchAll(new RegExp(`<${escaped}(?:\\s[^<>]*?)?/>`, 'g'))].length;

  return opens - closes - selfClosing;
}

function untilBlank(lines: string[], from: number): number {
  let at = from;
  while (at < lines.length && !isBlank(lines[at])) {
    at += 1;
  }

  return at;
}

function untilClosed(lines: string[], from: number, name: string): number {
  let depth = 0;
  let at = from;
  while (at < lines.length) {
    depth += tagDepth(lines[at], name);
    at += 1;
    if (depth <= 0 && (at >= lines.length || isBlank(lines[at]))) {
      return at;
    }
  }

  return at;
}

function untilComment(lines: string[], from: number): number {
  let at = from;
  while (at < lines.length && !lines[at].includes('-->')) {
    at += 1;
  }

  return Math.min(at + 1, lines.length);
}

function listEnd(lines: string[], from: number): number {
  let at = from + 1;
  while (at < lines.length) {
    if (!isBlank(lines[at])) {
      if (!LIST_ITEM.test(lines[at]) && !INDENTED.test(lines[at])) {
        break;
      }
      at += 1;
      continue;
    }
    const next = lines.slice(at).findIndex((line) => !isBlank(line));
    if (next < 0 || !(LIST_ITEM.test(lines[at + next]) && lines[at + next].match(/^[ \t]*/)![0].length > 0) && !(INDENTED.test(lines[at + next]) && !LIST_ITEM.test(lines[at + next]))) {
      break;
    }
    at += next;
  }

  return at;
}

function fenceEnd(lines: string[], from: number): number {
  const marker = FENCE.exec(lines[from])![1];
  let at = from + 1;
  while (at < lines.length && !lines[at].trimStart().startsWith(marker)) {
    at += 1;
  }

  return Math.min(at + 1, lines.length);
}

function starts(line: string, next: string | undefined): boolean {
  return HEADING.test(bare(line)) || FENCE.test(line) || QUOTE.test(line) || LIST_ITEM.test(line) || RULE.test(bare(line)) || (line.includes('|') && next !== undefined && TABLE_RULE.test(bare(next)));
}

function kindOf(lines: string[], at: number): { kind: BlockKind; end: number; level?: number } {
  const line = lines[at];
  const text = bare(line);
  const next = lines[at + 1];

  if (FENCE.test(line)) {
    return { kind: BlockKind.Code, end: fenceEnd(lines, at) };
  }
  const heading = HEADING.exec(text);
  if (heading) {
    return { kind: BlockKind.Heading, end: at + 1, level: heading[1].length };
  }
  if (RULE.test(text)) {
    return { kind: BlockKind.Rule, end: at + 1 };
  }
  if (IMAGE.test(text)) {
    return { kind: BlockKind.Image, end: at + 1 };
  }
  if (COMMENT_OPEN.test(text)) {
    return { kind: BlockKind.Locked, end: untilComment(lines, at) };
  }
  const tag = TAG_OPEN.exec(text);
  if (tag) {
    return { kind: BlockKind.Locked, end: untilClosed(lines, at, tag[1]) };
  }
  if (ESM.test(text) || EXPRESSION.test(text) || LINK_DEFINITION.test(text) || (text.includes('|') && next !== undefined && TABLE_RULE.test(bare(next)))) {
    return { kind: BlockKind.Locked, end: untilBlank(lines, at) };
  }
  if (QUOTE.test(line)) {
    let end = at + 1;
    while (end < lines.length && !isBlank(lines[end]) && !starts(lines[end], lines[end + 1]) || (end < lines.length && QUOTE.test(lines[end]))) {
      end += 1;
    }

    return { kind: BlockKind.Quote, end };
  }
  if (LIST_ITEM.test(line)) {
    return { kind: BlockKind.List, end: listEnd(lines, at) };
  }

  let end = at + 1;
  while (end < lines.length && !isBlank(lines[end]) && !starts(lines[end], lines[end + 1]) && !TAG_OPEN.test(bare(lines[end]))) {
    end += 1;
  }

  return { kind: BlockKind.Paragraph, end };
}

export function blocksOf(body: string): Body {
  const lines = body.split(/(?<=\n)/).filter((line) => line !== '');
  const blocks: Block[] = [];
  let lead = '';
  let at = 0;

  while (at < lines.length) {
    if (isBlank(lines[at])) {
      const from = at;
      while (at < lines.length && isBlank(lines[at])) {
        at += 1;
      }
      const gap = lines.slice(from, at).join('');
      blocks.length === 0 ? (lead += gap) : (blocks[blocks.length - 1].gap += gap);
      continue;
    }

    const found = kindOf(lines, at);
    const source = lines.slice(at, found.end).join('');
    const trailing = /(\r?\n)$/.exec(source)?.[1] ?? '';
    blocks.push({ kind: found.kind, source: source.slice(0, source.length - trailing.length), gap: trailing, level: found.level });
    at = found.end;
  }

  return { lead, blocks: blocks.map((block) => (block.level === undefined ? { kind: block.kind, source: block.source, gap: block.gap } : block)) };
}

export const joinBlocks = ({ lead, blocks }: Body): string => lead + blocks.map((block) => block.source + block.gap).join('');

export function textOf(block: Block): string {
  const lines = block.source.split('\n');
  if (block.kind === BlockKind.Heading) {
    return HEADING.exec(block.source)?.[2] ?? block.source;
  }
  if (block.kind === BlockKind.Quote) {
    return lines.map((line) => line.replace(QUOTE_MARKER, '')).join('\n');
  }

  return block.source;
}

export function withText(block: Block, text: string): Block {
  if (block.kind === BlockKind.Heading) {
    return { ...block, source: `${'#'.repeat(block.level ?? 1)} ${text}` };
  }
  if (block.kind === BlockKind.Quote) {
    return { ...block, source: text.split('\n').map((line) => `> ${line}`).join('\n') };
  }

  return { ...block, source: text };
}

const CONVERTIBLE = new Set([BlockKind.Paragraph, BlockKind.Heading, BlockKind.List, BlockKind.Quote]);
const LIST_MARKER = /^[ \t]*([-*+]|\d+[.)])[ \t]+/;

const plainLines = (block: Block): string[] => {
  const text = block.kind === BlockKind.Heading ? textOf(block) : block.kind === BlockKind.Quote ? textOf(block) : block.source;

  return text.split('\n').map((line) => (block.kind === BlockKind.List ? line.replace(LIST_MARKER, '') : line));
};

export function withKind(block: Block, kind: BlockKind, level = 2): Block {
  if (!CONVERTIBLE.has(block.kind) || !CONVERTIBLE.has(kind)) {
    return block;
  }
  const lines = plainLines(block);
  const sources: Partial<Record<BlockKind, string>> = {
    [BlockKind.Paragraph]: lines.join('\n'),
    [BlockKind.Heading]: `${'#'.repeat(level)} ${lines.join(' ')}`,
    [BlockKind.List]: lines.map((line) => `- ${line}`).join('\n'),
    [BlockKind.Quote]: lines.map((line) => `> ${line}`).join('\n')
  };

  return kind === BlockKind.Heading ? { kind, level, source: sources[kind]!, gap: block.gap } : { kind, source: sources[kind]!, gap: block.gap };
}

export const isEditable = (block: Block): boolean => block.kind !== BlockKind.Locked && block.kind !== BlockKind.Rule && block.kind !== BlockKind.Code;
