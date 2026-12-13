export type El = {
  readonly tag: string;
  readonly attrs: Readonly<Record<string, string>>;
  readonly children: Node[];
  parent: El | null;
};

export type Node = El | string;

export type Parsed = {
  readonly root: El;
  readonly styles: readonly string[];
  readonly stylesheetHrefs: readonly string[];
};

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const SELF_CLOSING_ON_OPEN = new Set(['p', 'li']);
const TOKEN = /<!--[\s\S]*?-->|<(script|style|svg|template|noscript)\b[^>]*?(?:\/>|>[\s\S]*?<\/\1\s*>)|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|[^<]+|</g;
const ATTR = /([^\s=\/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const OPAQUE_BODY = /^<(\w+)\b([^>]*?)(\/?)>([\s\S]*?)(?:<\/\1\s*>)?$/;

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', rarr: '→', copy: '©'
};

export const decode = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }

    return ENTITIES[body.toLowerCase()] ?? whole;
  });

function parseAttrs(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};

  for (const match of source.matchAll(ATTR)) {
    attrs[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? '');
  }

  return attrs;
}

const element = (tag: string, attrs: Record<string, string>, parent: El | null): El => ({ tag, attrs, children: [], parent });

function closeTo(current: El, tag: string): El {
  for (let el: El | null = current; el; el = el.parent) {
    if (el.tag === tag) {
      return el.parent ?? el;
    }
  }

  return current;
}

export function parseHtml(html: string): Parsed {
  const root = element('#root', {}, null);
  const styles: string[] = [];
  const stylesheetHrefs: string[] = [];
  let current = root;

  for (const match of html.matchAll(TOKEN)) {
    const token = match[0];

    if (token.startsWith('<!--') || token === '<') {
      continue;
    }

    if (match[1]) {
      const opaque = OPAQUE_BODY.exec(token);
      const tag = match[1].toLowerCase();

      if (tag === 'style' && opaque) {
        styles.push(opaque[4]);
        continue;
      }

      if (tag === 'svg' || tag === 'noscript') {
        const leaf = element(tag, parseAttrs(opaque?.[2] ?? ''), current);
        current.children.push(leaf);
      }
      continue;
    }

    if (!match[3]) {
      const text = decode(token);
      if (text.trim()) {
        current.children.push(text);
      }
      continue;
    }

    const tag = match[3].toLowerCase();

    if (match[2]) {
      current = closeTo(current, tag);
      continue;
    }

    if (SELF_CLOSING_ON_OPEN.has(tag) && current.tag === tag) {
      current = current.parent ?? current;
    }

    const attrs = parseAttrs(match[4]);
    const el = element(tag, attrs, current);
    current.children.push(el);

    if (tag === 'link' && /\bstylesheet\b/i.test(attrs.rel ?? '') && attrs.href) {
      stylesheetHrefs.push(attrs.href);
    }

    const selfClosed = match[4].trimEnd().endsWith('/');
    if (!VOID.has(tag) && !selfClosed) {
      current = el;
    }
  }

  return { root, styles, stylesheetHrefs };
}

export function* walk(el: El): Generator<El> {
  yield el;

  for (const child of el.children) {
    if (typeof child !== 'string') {
      yield* walk(child);
    }
  }
}

export const classesOf = (el: El): string[] => (el.attrs.class ?? '').split(/\s+/).filter(Boolean);

export function textOf(el: El): string {
  return el.children
    .map((child) => (typeof child === 'string' ? child : child.tag === 'svg' ? '' : textOf(child)))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function bodyOf(root: El): El {
  for (const el of walk(root)) {
    if (el.tag === 'body') {
      return el;
    }
  }

  return root;
}

export const ancestors = (el: El): El[] => {
  const chain: El[] = [];

  for (let up = el.parent; up; up = up.parent) {
    chain.push(up);
  }

  return chain;
};
