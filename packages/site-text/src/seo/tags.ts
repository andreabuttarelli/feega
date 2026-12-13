import { decodeEntities, flat } from '../flat';
import { stringOf, unitOf } from './object-literal';
import { absent, KEYS, NOINDEX_ON, REFUSED, SeoKey, State, type Changes, type Readings, type Wrote, type Writer } from './model';

export type Region = { start: number; end: number };

export type Dialect = {
  open: RegExp;
  close: string;
  braces: boolean;
  selfClose: string;
  create: (text: string) => string | null;
};

type Spec = { tag: 'meta' | 'link'; by: string; is: string; holds: 'content' | 'href' };

const SPECS: Record<Exclude<SeoKey, SeoKey.Title | SeoKey.Noindex>, Spec[]> = {
  [SeoKey.Description]: [{ tag: 'meta', by: 'name', is: 'description', holds: 'content' }],
  [SeoKey.OgTitle]: [{ tag: 'meta', by: 'property', is: 'og:title', holds: 'content' }],
  [SeoKey.OgDescription]: [{ tag: 'meta', by: 'property', is: 'og:description', holds: 'content' }],
  [SeoKey.Image]: [
    { tag: 'meta', by: 'property', is: 'og:image', holds: 'content' },
    { tag: 'meta', by: 'name', is: 'twitter:image', holds: 'content' }
  ],
  [SeoKey.Video]: [{ tag: 'meta', by: 'property', is: 'og:video', holds: 'content' }],
  [SeoKey.Canonical]: [{ tag: 'link', by: 'rel', is: 'canonical', holds: 'href' }]
};

const ROBOTS: Spec = { tag: 'meta', by: 'name', is: 'robots', holds: 'content' };
const TWITTER_CARD: Spec = { tag: 'meta', by: 'name', is: 'twitter:card', holds: 'content' };
const LARGE_CARD = 'summary_large_image';
const NOINDEX = 'noindex';
const TAG_BODY = `(?:"[^"]*"|'[^']*'|\\{[^}]*\\}|[^>"'{])*`;
const TITLE = /<title\b[^>]*>([\s\S]*?)<\/title>/i;

export const tagPattern = (name: string) => new RegExp(`<${name}\\b${TAG_BODY}>`, 'gi');
const attrPattern = (name: string) => new RegExp(`(\\s${name}\\s*=\\s*)("[^"]*"|'[^']*'|\\{[^}]*\\})`, 'i');

export type Attr = { value: string; computed: boolean; at: number; end: number; quote: string; inner: string };

export function attrOf(tag: string, name: string): Attr | null {
  const found = attrPattern(name).exec(tag);
  if (!found) {
    return null;
  }
  const raw = found[2];
  const at = found.index + found[1].length;
  const inner = raw.slice(1, -1);
  if (raw.startsWith('{')) {
    const literal = stringOf(inner);

    return { value: literal ?? '', computed: literal === null, at, end: at + raw.length, quote: '{', inner };
  }

  return { value: decodeEntities(inner), computed: inner.includes('{'), at, end: at + raw.length, quote: raw[0], inner };
}

export function regionOf(text: string, dialect: Dialect): Region | null {
  const open = dialect.open.exec(text);
  if (!open) {
    return null;
  }
  const start = open.index + open[0].length;
  const end = text.indexOf(dialect.close, start);

  return end === -1 ? null : { start, end };
}

type Hit = { at: number; end: number; tag: string };

function hitOf(text: string, region: Region, spec: Spec): Hit | null {
  for (const found of text.slice(region.start, region.end).matchAll(tagPattern(spec.tag))) {
    if (attrOf(found[0], spec.by)?.value === spec.is) {
      return { at: region.start + found.index!, end: region.start + found.index! + found[0].length, tag: found[0] };
    }
  }

  return null;
}

function readSpec(text: string, region: Region, spec: Spec) {
  const hit = hitOf(text, region, spec);
  const attr = hit && attrOf(hit.tag, spec.holds);

  return attr ? { value: flat(attr.value), state: attr.computed ? State.Dynamic : State.Literal, ...(attr.computed && { expression: attr.inner, at: hit.at }) } : null;
}

function robotsTokens(content: string): string[] {
  return content.split(',').map((token) => token.trim()).filter(Boolean);
}

export function tagReader(dialect: Dialect) {
  return (text: string): Readings => {
    const region = regionOf(text, dialect);
    const out = absent();
    if (!region) {
      return out;
    }
    const title = TITLE.exec(text.slice(region.start, region.end));
    if (title) {
      out[SeoKey.Title] = { value: flat(decodeEntities(title[1])), state: dialect.braces && title[1].includes('{') ? State.Dynamic : State.Literal, ...(dialect.braces && title[1].includes('{') && { expression: title[1].trim(), at: region.start + title.index }) };
    }
    for (const key of [SeoKey.Description, SeoKey.OgTitle, SeoKey.OgDescription, SeoKey.Image, SeoKey.Video, SeoKey.Canonical] as const) {
      const read = SPECS[key].map((spec) => readSpec(text, region, spec)).find(Boolean);
      read && (out[key] = read);
    }
    const robots = readSpec(text, region, ROBOTS);
    if (robots) {
      const on = robotsTokens(robots.value).includes(NOINDEX);
      out[SeoKey.Noindex] = { value: on ? NOINDEX_ON : '', state: robots.state };
    }

    return out;
  };
}

const escapeText = (dialect: Dialect, value: string) => value.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]!).replace(/[{}]/g, (char) => (dialect.braces ? `&#${char.charCodeAt(0)};` : char));

const escapeAttr = (dialect: Dialect, value: string, quote: string) => escapeText(dialect, value).split(quote).join(quote === '"' ? '&quot;' : '&#39;');

function lineIndent(text: string, region: Region): string {
  const inner = text.slice(region.start, region.end);
  const lines = inner.split('\n').filter((line) => line.trim());
  const sibling = lines[0]?.match(/^[ \t]*/)![0];
  if (sibling) {
    return sibling;
  }
  const opener = text.slice(0, region.start).split('\n').pop()!.match(/^[ \t]*/)![0];

  return opener + unitOf(text);
}

function styleOf(text: string, region: Region, dialect: Dialect): string {
  const last = (text.slice(region.start, region.end).match(tagPattern('meta')) ?? []).pop();

  return last === undefined ? dialect.selfClose : last.endsWith('/>') ? ' />' : '>';
}

function insertAt(text: string, region: Region, source: string): string {
  const before = text.slice(0, region.end);
  const lineStart = before.lastIndexOf('\n') + 1;
  const onOwnLine = !before.slice(lineStart).trim();
  const indent = lineIndent(text, region);
  if (onOwnLine) {
    return `${text.slice(0, lineStart)}${indent}${source}\n${text.slice(lineStart)}`;
  }

  return `${text.slice(0, region.end)}\n${indent}${source}\n${text.slice(region.end)}`;
}

function removeHit(text: string, hit: Hit): string {
  const lineStart = text.lastIndexOf('\n', hit.at) + 1;
  const alone = !text.slice(lineStart, hit.at).trim() && !text.slice(hit.end).split('\n')[0].trim();

  return alone ? text.slice(0, lineStart) + text.slice(text.indexOf('\n', hit.end) + 1) : text.slice(0, hit.at) + text.slice(hit.end);
}

function setAttr(dialect: Dialect, tag: string, spec: Spec, value: string): string | null {
  const attr = attrOf(tag, spec.holds);
  if (!attr) {
    return null;
  }
  if (attr.computed) {
    return null;
  }
  const next = attr.quote === '{' ? `{'${value.replace(/['\\]/g, '\\$&')}'}` : `${attr.quote}${escapeAttr(dialect, value, attr.quote)}${attr.quote}`;

  return tag.slice(0, attr.at) + next + tag.slice(attr.end);
}

function setSpec(text: string, dialect: Dialect, spec: Spec, value: string): Wrote {
  const region = regionOf(text, dialect);
  if (!region) {
    return { ok: false, reason: REFUSED.nowhere };
  }
  const hit = hitOf(text, region, spec);
  if (hit && !value) {
    return { ok: true, text: removeHit(text, hit) };
  }
  if (hit) {
    const tag = setAttr(dialect, hit.tag, spec, value);

    return tag === null ? { ok: false, reason: REFUSED.dynamic } : { ok: true, text: text.slice(0, hit.at) + tag + text.slice(hit.end) };
  }
  if (!value) {
    return { ok: true, text };
  }
  const attrs = `${spec.by}="${spec.is}" ${spec.holds}="${escapeAttr(dialect, value, '"')}"`;
  const source = `<${spec.tag} ${attrs}${styleOf(text, region, dialect)}`;

  return { ok: true, text: insertAt(text, region, source) };
}

function setTitle(text: string, dialect: Dialect, value: string): Wrote {
  const region = regionOf(text, dialect);
  if (!region) {
    return { ok: false, reason: REFUSED.nowhere };
  }
  if (!value) {
    return { ok: false, reason: 'The title is empty' };
  }
  const inner = text.slice(region.start, region.end);
  const found = TITLE.exec(inner);
  if (found && dialect.braces && found[1].includes('{')) {
    return { ok: false, reason: REFUSED.dynamic };
  }
  if (found) {
    const at = region.start + found.index + found[0].indexOf('>', 6) + 1;

    return { ok: true, text: text.slice(0, at) + escapeText(dialect, value) + text.slice(at + found[1].length) };
  }

  return { ok: true, text: insertAt(text, region, `<title>${escapeText(dialect, value)}</title>`) };
}

function setImage(text: string, dialect: Dialect, value: string): Wrote {
  let current: Wrote = { ok: true, text };
  for (const spec of SPECS[SeoKey.Image]) {
    current = current.ok ? setSpec(current.text, dialect, spec, value) : current;
  }
  if (!current.ok || !value) {
    return current;
  }
  const region = regionOf(current.text, dialect)!;

  return hitOf(current.text, region, TWITTER_CARD) ? current : setSpec(current.text, dialect, TWITTER_CARD, LARGE_CARD);
}

function setNoindex(text: string, dialect: Dialect, value: string): Wrote {
  const region = regionOf(text, dialect);
  if (!region) {
    return { ok: false, reason: REFUSED.nowhere };
  }
  const hit = hitOf(text, region, ROBOTS);
  const attr = hit && attrOf(hit.tag, 'content');
  if (attr?.computed) {
    return { ok: false, reason: REFUSED.dynamic };
  }
  const tokens = robotsTokens(attr?.value ?? '').filter((token) => token !== NOINDEX);
  const next = value === NOINDEX_ON ? [NOINDEX, ...tokens] : tokens;

  return setSpec(text, dialect, ROBOTS, next.join(', '));
}

type Setter = (text: string, dialect: Dialect, value: string) => Wrote;

const SETTERS: Record<SeoKey, Setter> = {
  [SeoKey.Title]: setTitle,
  [SeoKey.Description]: (text, dialect, value) => setSpec(text, dialect, SPECS[SeoKey.Description][0], value),
  [SeoKey.OgTitle]: (text, dialect, value) => setSpec(text, dialect, SPECS[SeoKey.OgTitle][0], value),
  [SeoKey.OgDescription]: (text, dialect, value) => setSpec(text, dialect, SPECS[SeoKey.OgDescription][0], value),
  [SeoKey.Image]: setImage,
  [SeoKey.Video]: (text, dialect, value) => setSpec(text, dialect, SPECS[SeoKey.Video][0], value),
  [SeoKey.Canonical]: (text, dialect, value) => setSpec(text, dialect, SPECS[SeoKey.Canonical][0], value),
  [SeoKey.Noindex]: setNoindex
};

export function tagWriter(dialect: Dialect): Writer {
  const read = tagReader(dialect);

  return {
    read,
    write(text, changes: Changes) {
      let current = regionOf(text, dialect) ? text : dialect.create(text);
      if (current === null) {
        return { ok: false, reason: REFUSED.nowhere };
      }
      for (const key of KEYS.filter((one) => changes[one] !== undefined)) {
        const done = SETTERS[key](current, dialect, changes[key]!);
        if (!done.ok) {
          return done;
        }
        current = done.text;
      }

      return { ok: true, text: current };
    }
  };
}
