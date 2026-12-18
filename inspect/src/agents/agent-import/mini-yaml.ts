export type YamlValue = string | YamlValue[] | { [key: string]: YamlValue };
export type YamlMap = { [key: string]: YamlValue };

type Line = { indent: number; text: string; blank: boolean };
type Parsed = { value: YamlValue; next: number };

const FRONT = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;
const KEY = /^([^\s:#][^:]*?):(?:\s+(.*))?$/;
const ITEM = /^-(?:\s+(.*))?$/;
const BLOCK_SCALAR = /^([|>])[+-]?$/;
const LIST_PIECE = /("[^"]*"|'[^']*'|[^,])+/g;
const LIST_ITEM_OFFSET = 2;

const unquote = (raw: string): string => {
  const text = raw.trim();
  const quote = text[0];

  return text.length >= 2 && (quote === '"' || quote === "'") && text.endsWith(quote) ? text.slice(1, -1) : text;
};

const inlineValue = (raw: string): YamlValue => {
  const text = raw.trim();
  if (text.startsWith('[') && text.endsWith(']')) {
    return (text.slice(1, -1).match(LIST_PIECE) ?? []).map(unquote).filter(Boolean);
  }

  return unquote(text);
};

const linesOf = (text: string): Line[] =>
  text.split('\n').map((raw) => {
    const body = raw.trimStart();

    return { indent: raw.length - body.length, text: body.trimEnd(), blank: body.trim() === '' };
  });

const skipBlank = (lines: Line[], at: number): number => {
  let next = at;
  while (next < lines.length && (lines[next].blank || lines[next].text.startsWith('#'))) {
    next += 1;
  }

  return next;
};

function blockScalar(lines: Line[], at: number, parent: number, style: string): Parsed {
  const taken: Line[] = [];
  let next = at;
  while (next < lines.length && (lines[next].blank || lines[next].indent > parent)) {
    taken.push(lines[next]);
    next += 1;
  }
  const inset = Math.min(...taken.filter((line) => !line.blank).map((line) => line.indent));
  const rows = taken.map((line) => (line.blank ? '' : ' '.repeat(line.indent - inset) + line.text));
  const joined = style === '>' ? rows.join('\n').replace(/([^\n])\n(?=[^\n])/g, '$1 ') : rows.join('\n');

  return { value: joined.replace(/\n+$/, ''), next };
}

function listAt(lines: Line[], at: number, indent: number): Parsed {
  const items: YamlValue[] = [];
  let next = skipBlank(lines, at);
  while (next < lines.length && lines[next].indent === indent && ITEM.test(lines[next].text)) {
    const rest = (ITEM.exec(lines[next].text)![1] ?? '').trim();
    if (KEY.test(rest) && !rest.startsWith('[')) {
      const shifted = lines.slice();
      shifted[next] = { indent: indent + LIST_ITEM_OFFSET, text: rest, blank: false };
      const parsed = mapAt(shifted, next, indent + LIST_ITEM_OFFSET);
      items.push(parsed.value);
      next = skipBlank(lines, parsed.next);
      continue;
    }
    items.push(inlineValue(rest));
    next = skipBlank(lines, next + 1);
  }

  return { value: items, next };
}

function mapAt(lines: Line[], at: number, indent: number): Parsed {
  const map: YamlMap = {};
  let next = skipBlank(lines, at);
  while (next < lines.length && lines[next].indent === indent && !ITEM.test(lines[next].text)) {
    const match = KEY.exec(lines[next].text);
    if (!match) {
      next = skipBlank(lines, next + 1);
      continue;
    }
    const key = unquote(match[1]);
    const rest = (match[2] ?? '').trim();
    const scalar = BLOCK_SCALAR.exec(rest);
    if (scalar) {
      const parsed = blockScalar(lines, next + 1, indent, scalar[1]);
      map[key] = parsed.value;
      next = skipBlank(lines, parsed.next);
      continue;
    }
    if (rest) {
      map[key] = inlineValue(rest);
      next = skipBlank(lines, next + 1);
      continue;
    }
    const child = skipBlank(lines, next + 1);
    const nested = child < lines.length && (lines[child].indent > indent || (lines[child].indent === indent && ITEM.test(lines[child].text)));
    if (!nested) {
      map[key] = '';
      next = child;
      continue;
    }
    const parsed = valueAt(lines, child, lines[child].indent);
    map[key] = parsed.value;
    next = skipBlank(lines, parsed.next);
  }

  return { value: map, next };
}

function valueAt(lines: Line[], at: number, indent: number): Parsed {
  return ITEM.test(lines[at].text) ? listAt(lines, at, indent) : mapAt(lines, at, indent);
}

export function yamlOf(text: string): YamlMap {
  const lines = linesOf(text.replace(/\r\n/g, '\n'));
  const start = skipBlank(lines, 0);
  if (start >= lines.length) {
    return {};
  }
  const { value } = valueAt(lines, start, lines[start].indent);

  return Array.isArray(value) || typeof value === 'string' ? {} : value;
}

export function frontmatterOf(text: string): { fields: YamlMap; body: string } {
  const match = FRONT.exec(text.replace(/\r\n/g, '\n'));
  if (!match) {
    return { fields: {}, body: text.replace(/\r\n/g, '\n') };
  }

  return { fields: yamlOf(match[1]), body: match[2].trim() };
}
