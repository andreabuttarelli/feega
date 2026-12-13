import { flat } from '../flat';
import { absent, NOINDEX_ON, REFUSED, SeoKey, State, type Changes, type Reading, type Readings, type Wrote, type Writer } from './model';
import { closeOf, literalAt, propOf, quoted, quoteOf, rawOf, stringOf, unitOf, withoutProp, withProp, type Literal } from './object-literal';

const METADATA = /export\s+const\s+metadata\b[^=\n]*=\s*(?=\{)/;
const DYNAMIC_EXPORT = /export\s+(?:async\s+)?function\s+generateMetadata\b|export\s+const\s+generateMetadata\b/;
const CLIENT = /^\s*(['"])use client\1/;
const CARD = 'summary_large_image';
const DEFAULT = 'default';

type Path = string[];

const PATHS: Partial<Record<SeoKey, Path[]>> = {
  [SeoKey.Description]: [['description']],
  [SeoKey.OgTitle]: [['openGraph', 'title']],
  [SeoKey.OgDescription]: [['openGraph', 'description']],
  [SeoKey.Canonical]: [['alternates', 'canonical']]
};

const IMAGES: Path[] = [['openGraph', 'images'], ['twitter', 'images']];

const VIDEOS: Path[] = [['openGraph', 'videos']];

function metadataOpen(text: string): number | null {
  const found = METADATA.exec(text);

  return found ? found.index + found[0].length : null;
}

function literalOfProp(text: string, literal: Literal, key: string): Literal | null {
  const prop = propOf(literal, key);

  return prop && text[prop.valueStart] === '{' ? literalAt(text, prop.valueStart) : null;
}

function valueAt(text: string, root: Literal, path: Path): Reading {
  let literal: Literal | null = root;
  for (const key of path.slice(0, -1)) {
    literal = literal && literalOfProp(text, literal, key);
  }
  const prop = literal && propOf(literal, path[path.length - 1]);
  if (!prop) {
    return { value: '', state: State.Absent };
  }
  const value = stringOf(rawOf(text, prop));

  return value === null ? { value: '', state: State.Dynamic, expression: rawOf(text, prop) } : { value: flat(value), state: State.Literal };
}

function titleOf(text: string, root: Literal): Reading {
  const inner = literalOfProp(text, root, SeoKey.Title);

  return inner ? valueAt(text, inner, [DEFAULT]) : valueAt(text, root, [SeoKey.Title]);
}

function mediaOf(text: string, root: Literal, name: string): Reading {
  const open = literalOfProp(text, root, 'openGraph');
  const prop = open && propOf(open, name);
  if (!prop) {
    return { value: '', state: State.Absent };
  }
  const raw = rawOf(text, prop).trim();
  const first = raw.startsWith('[') ? raw.slice(1, closeOf(raw, 0)).trim() : raw;
  const direct = stringOf(first.split(',')[0]);
  if (direct !== null) {
    return { value: direct, state: State.Literal };
  }
  if (first.startsWith('{')) {
    const object = literalAt(first, 0)!;
    const url = propOf(object, 'url');
    const value = url && stringOf(rawOf(first, url));

    return value ? { value, state: State.Literal } : { value: '', state: State.Dynamic };
  }

  return { value: '', state: State.Dynamic, expression: raw };
}

function robotsOf(text: string, root: Literal): Reading {
  const prop = propOf(root, 'robots');
  if (!prop) {
    return { value: '', state: State.Absent };
  }
  const direct = stringOf(rawOf(text, prop));
  if (direct !== null) {
    return { value: direct.includes('noindex') ? NOINDEX_ON : '', state: State.Literal };
  }
  const inner = literalOfProp(text, root, 'robots');
  const index = inner && propOf(inner, 'index');
  if (!index) {
    return { value: '', state: State.Absent };
  }
  const flag = rawOf(text, index).trim();

  return flag === 'false' ? { value: NOINDEX_ON, state: State.Literal } : flag === 'true' ? { value: '', state: State.Literal } : { value: '', state: State.Dynamic };
}

function read(text: string): Readings {
  const out = absent();
  if (DYNAMIC_EXPORT.test(text)) {
    return Object.fromEntries(Object.keys(out).map((key) => [key, { value: '', state: State.Dynamic }])) as Readings;
  }
  const open = metadataOpen(text);
  const root = open === null ? null : literalAt(text, open);
  if (!root) {
    return out;
  }
  out[SeoKey.Title] = titleOf(text, root);
  out[SeoKey.Description] = valueAt(text, root, PATHS[SeoKey.Description]![0]);
  out[SeoKey.OgTitle] = valueAt(text, root, PATHS[SeoKey.OgTitle]![0]);
  out[SeoKey.OgDescription] = valueAt(text, root, PATHS[SeoKey.OgDescription]![0]);
  out[SeoKey.Canonical] = valueAt(text, root, PATHS[SeoKey.Canonical]![0]);
  out[SeoKey.Image] = mediaOf(text, root, 'images');
  out[SeoKey.Video] = mediaOf(text, root, 'videos');
  out[SeoKey.Noindex] = robotsOf(text, root);

  return out;
}

const nested = (path: Path, value: string): string => (path.length === 1 ? value : `{ ${path[1]}: ${nested(path.slice(1), value)} }`);

function setPath(text: string, open: number, path: Path, value: string, unit: string): string | null {
  const literal = literalAt(text, open);
  if (!literal) {
    return null;
  }
  const prop = propOf(literal, path[0]);
  if (path.length === 1) {
    return prop ? text.slice(0, prop.valueStart) + value + text.slice(prop.valueEnd) : withProp(text, literal, `${path[0]}: ${value}`, unit);
  }
  if (!prop) {
    return withProp(text, literal, `${path[0]}: ${nested(path, value)}`, unit);
  }

  return text[prop.valueStart] === '{' ? setPath(text, prop.valueStart, path.slice(1), value, unit) : null;
}

function drop(text: string, open: number, path: Path): string {
  const literal = literalAt(text, open)!;
  const prop = propOf(literal, path[0]);
  if (!prop) {
    return text;
  }
  if (path.length === 1 || text[prop.valueStart] !== '{') {
    return path.length === 1 ? withoutProp(text, literal, prop) : text;
  }

  return drop(text, prop.valueStart, path.slice(1));
}

function keep(text: string, quote: string, value: string, existing: string | null): string {
  const mark = existing?.trim()[0];

  return quoted(value, mark && `'"\``.includes(mark) ? mark : quote);
}

function setText(text: string, open: number, path: Path, value: string, unit: string): string | null {
  if (!value) {
    return drop(text, open, path);
  }
  const root = literalAt(text, open)!;
  let literal: Literal | null = root;
  for (const key of path.slice(0, -1)) {
    literal = literal && literalOfProp(text, literal, key);
  }
  const prop = literal && propOf(literal, path[path.length - 1]);
  const existing = prop ? rawOf(text, prop) : null;
  if (existing !== null && stringOf(existing) === null) {
    return null;
  }

  return setPath(text, open, path, keep(text, quoteOf(text), value, existing), unit);
}

function setTitle(text: string, open: number, value: string, unit: string): string | null {
  const root = literalAt(text, open)!;
  const prop = propOf(root, SeoKey.Title);
  if (prop && text[prop.valueStart] === '{') {
    return setText(text, prop.valueStart, [DEFAULT], value, unit);
  }

  return value ? setText(text, open, [SeoKey.Title], value, unit) : null;
}

const setMedia = (paths: Path[]) => (text: string, open: number, value: string, unit: string): string | null => {
  let current: string | null = text;
  for (const path of paths) {
    if (current === null) {
      return null;
    }
    const root = literalAt(current, open)!;
    const parent = literalOfProp(current, root, path[0]);
    const prop = parent && propOf(parent, path[1]);
    const raw = prop ? rawOf(current, prop).trim() : '';
    if (prop && value && raw.startsWith('[')) {
      const now: string = current;
      const inside: number = prop.valueStart + now.slice(prop.valueStart).indexOf('[') + 1;
      const first: string = now.slice(inside).trimStart();
      const at: number = inside + now.slice(inside).length - first.length;
      const end: number = first.startsWith('{') ? closeOf(now, at) + 1 : at + first.search(/,|\]|$/);
      const replaced: string | null = first.startsWith('{') ? setText(now, at, ['url'], value, unit) : null;
      current = first.startsWith('{') ? replaced : now.slice(0, at) + keep(now, quoteOf(now), value, now.slice(at, end)) + now.slice(end);
      continue;
    }
    const source = value ? `[${quoted(value, quoteOf(current))}]` : '';
    current = value ? setPath(current, open, path, source, unit) : drop(current, open, path);
    const twitterNew = value && path[0] === 'twitter' && !(parent && propOf(parent, 'card'));
    if (current !== null && twitterNew) {
      const twitter = literalOfProp(current, literalAt(current, open)!, 'twitter');
      twitter && (current = setPath(current, open, ['twitter', 'card'], quoted(CARD, quoteOf(current)), unit));
    }
  }

  return current;
};

function setRobots(text: string, open: number, value: string, unit: string): string | null {
  const root = literalAt(text, open)!;
  const prop = propOf(root, 'robots');
  const on = value === NOINDEX_ON;
  if (prop && stringOf(rawOf(text, prop)) !== null) {
    return on ? text.slice(0, prop.valueStart) + '{ index: false }' + text.slice(prop.valueEnd) : drop(text, open, ['robots']);
  }
  if (!prop && !on) {
    return text;
  }

  return setPath(text, open, ['robots', 'index'], on ? 'false' : 'true', unit);
}

function created(text: string): string {
  const imports = [...text.matchAll(/^import\b[\s\S]*?from\s+['"][^'"]+['"];?[ \t]*$|^import\s+['"][^'"]+['"];?[ \t]*$/gm)].pop();
  const at = imports ? imports.index! + imports[0].length : 0;
  const rest = text.slice(at).replace(/^\n+/, '');

  return `${text.slice(0, at)}${at ? '\n\n' : ''}export const metadata = {\n};\n${rest ? '\n' : ''}${rest}`;
}

type Setter = (text: string, open: number, value: string, unit: string) => string | null;

const SETTERS: Record<SeoKey, Setter> = {
  [SeoKey.Title]: setTitle,
  [SeoKey.Description]: (text, open, value, unit) => setText(text, open, PATHS[SeoKey.Description]![0], value, unit),
  [SeoKey.OgTitle]: (text, open, value, unit) => setText(text, open, PATHS[SeoKey.OgTitle]![0], value, unit),
  [SeoKey.OgDescription]: (text, open, value, unit) => setText(text, open, PATHS[SeoKey.OgDescription]![0], value, unit),
  [SeoKey.Canonical]: (text, open, value, unit) => setText(text, open, PATHS[SeoKey.Canonical]![0], value, unit),
  [SeoKey.Image]: setMedia(IMAGES),
  [SeoKey.Video]: setMedia(VIDEOS),
  [SeoKey.Noindex]: setRobots
};

function write(text: string, changes: Changes): Wrote {
  if (DYNAMIC_EXPORT.test(text)) {
    return { ok: false, reason: REFUSED.dynamic };
  }
  if (CLIENT.test(text)) {
    return { ok: false, reason: REFUSED.client };
  }
  let current = text;
  if (metadataOpen(current) === null) {
    current = created(current);
  }
  for (const key of Object.values(SeoKey).filter((one) => changes[one] !== undefined)) {
    const next = SETTERS[key](current, metadataOpen(current)!, changes[key]!, unitOf(current));
    if (next === null) {
      return { ok: false, reason: REFUSED.dynamic };
    }
    current = next;
  }

  return { ok: true, text: current };
}

export const nextAppWriter: Writer = { read, write };
