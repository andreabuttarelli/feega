export enum BlockKind {
  Paragraph = 'paragraph',
  Heading = 'heading',
  List = 'list',
  Code = 'code',
  Table = 'table',
  Quote = 'quote',
  Rule = 'rule'
}

export enum InlineKind {
  Text = 'text',
  Code = 'code',
  Bold = 'bold',
  Italic = 'italic',
  Link = 'link'
}

export type Inline =
  | { kind: InlineKind.Text | InlineKind.Code | InlineKind.Bold | InlineKind.Italic; text: string }
  | { kind: InlineKind.Link; text: string; url: string };

export type Block =
  | { kind: BlockKind.Paragraph; inlines: Inline[] }
  | { kind: BlockKind.Heading; level: number; inlines: Inline[] }
  | { kind: BlockKind.List; ordered: boolean; items: Inline[][] }
  | { kind: BlockKind.Code; language: string; text: string }
  | { kind: BlockKind.Table; head: Inline[][]; rows: Inline[][][] }
  | { kind: BlockKind.Quote; inlines: Inline[] }
  | { kind: BlockKind.Rule };

const INLINE = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const FENCE = /^```(.*)$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|[\s:|-]+\|\s*$/;

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;

  for (const match of source.matchAll(INLINE)) {
    const at = match.index ?? 0;
    at > last && out.push({ kind: InlineKind.Text, text: source.slice(last, at) });
    last = at + match[0].length;

    if (match[1] !== undefined) {
      out.push({ kind: InlineKind.Code, text: match[1] });
      continue;
    }

    if (match[2] !== undefined) {
      out.push({ kind: InlineKind.Bold, text: match[2] });
      continue;
    }

    if (match[3] !== undefined) {
      out.push({ kind: InlineKind.Italic, text: match[3] });
      continue;
    }

    out.push({ kind: InlineKind.Link, text: match[4], url: match[5] });
  }

  last < source.length && out.push({ kind: InlineKind.Text, text: source.slice(last) });

  return out;
}

const cellsOf = (line: string): Inline[][] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => parseInline(cell.trim()));

const isBlockStart = (line: string): boolean =>
  FENCE.test(line) || HEADING.test(line) || QUOTE.test(line) || RULE.test(line) || BULLET.test(line) || NUMBERED.test(line) || TABLE_ROW.test(line);

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i++;
      continue;
    }

    const fence = FENCE.exec(line);

    if (fence) {
      const body: string[] = [];
      i++;

      while (i < lines.length && !FENCE.test(lines[i])) {
        body.push(lines[i++]);
      }

      i++;
      blocks.push({ kind: BlockKind.Code, language: fence[1].trim(), text: body.join('\n') });
      continue;
    }

    const heading = HEADING.exec(line);

    if (heading) {
      blocks.push({ kind: BlockKind.Heading, level: heading[1].length, inlines: parseInline(heading[2]) });
      i++;
      continue;
    }

    if (TABLE_ROW.test(line) && TABLE_RULE.test(lines[i + 1] ?? '')) {
      const head = cellsOf(line);
      const rows: Inline[][][] = [];
      i += 2;

      while (i < lines.length && TABLE_ROW.test(lines[i])) {
        rows.push(cellsOf(lines[i++]));
      }

      blocks.push({ kind: BlockKind.Table, head, rows });
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ kind: BlockKind.Rule });
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const quoted: string[] = [];

      while (i < lines.length && QUOTE.test(lines[i])) {
        quoted.push((QUOTE.exec(lines[i]) as RegExpExecArray)[1]);
        i++;
      }

      blocks.push({ kind: BlockKind.Quote, inlines: parseInline(quoted.join('\n')) });
      continue;
    }

    const ordered = NUMBERED.test(line);

    if (ordered || BULLET.test(line)) {
      const pattern = ordered ? NUMBERED : BULLET;
      const items: Inline[][] = [];

      while (i < lines.length && pattern.test(lines[i])) {
        items.push(parseInline((pattern.exec(lines[i]) as RegExpExecArray)[1]));
        i++;
      }

      blocks.push({ kind: BlockKind.List, ordered, items });
      continue;
    }

    const body: string[] = [];

    while (i < lines.length && lines[i].trim() !== '' && (body.length === 0 || !isBlockStart(lines[i]))) {
      body.push(lines[i++]);
    }

    blocks.push({ kind: BlockKind.Paragraph, inlines: parseInline(body.join('\n')) });
  }

  return blocks;
}
