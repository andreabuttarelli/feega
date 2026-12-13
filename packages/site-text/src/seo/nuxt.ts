import { flat } from '../flat';
import { absent, NOINDEX_ON, REFUSED, SeoKey, State, type Changes, type Reading, type Readings, type Wrote, type Writer } from './model';
import { closeOf, literalAt, propOf, quoted, quoteOf, rawOf, stringOf, unitOf, withoutProp, withProp, type Literal } from './object-literal';

const SEO_META = /useSeoMeta\s*\(\s*(?=\{)/;
const HEAD = /useHead\s*\(\s*(?=\{)/;
const SCRIPT_SETUP = /<script\b[^>]*\bsetup\b[^>]*>/;
const NOINDEX = 'noindex';

type Entry = { by: string; is: string; holds: string };

const META: Partial<Record<SeoKey, Entry>> = {
  [SeoKey.Description]: { by: 'name', is: 'description', holds: 'content' },
  [SeoKey.Noindex]: { by: 'name', is: 'robots', holds: 'content' }
};

const SEO_KEYS: Record<SeoKey, string[]> = {
  [SeoKey.Title]: ['title'],
  [SeoKey.Description]: ['description'],
  [SeoKey.OgTitle]: ['ogTitle'],
  [SeoKey.OgDescription]: ['ogDescription'],
  [SeoKey.Image]: ['ogImage', 'twitterImage'],
  [SeoKey.Video]: ['ogVideo'],
  [SeoKey.Canonical]: [],
  [SeoKey.Noindex]: ['robots']
};

const OG_VIDEO: Entry = { by: 'property', is: 'og:video', holds: 'content' };
const OG_TITLE: Entry = { by: 'property', is: 'og:title', holds: 'content' };
const OG_DESCRIPTION: Entry = { by: 'property', is: 'og:description', holds: 'content' };

const openOf = (text: string, pattern: RegExp): number | null => {
  const found = pattern.exec(text);

  return found ? found.index + found[0].length : null;
};

function entriesOf(text: string, literal: Literal, key: string): Literal[] {
  const prop = propOf(literal, key);
  if (!prop || text[prop.valueStart] !== '[') {
    return [];
  }
  const out: Literal[] = [];
  let at = prop.valueStart + 1;
  while (at < prop.valueEnd) {
    const open = text.indexOf('{', at);
    const close = open === -1 ? -1 : closeOf(text, open);
    if (open === -1 || open >= prop.valueEnd || close === -1) {
      break;
    }
    out.push(literalAt(text, open)!);
    at = close + 1;
  }

  return out;
}

function stringProp(text: string, literal: Literal | null, key: string): Reading {
  const prop = literal && propOf(literal, key);
  if (!prop) {
    return { value: '', state: State.Absent };
  }
  const value = stringOf(rawOf(text, prop));

  return value === null ? { value: '', state: State.Dynamic } : { value: flat(value), state: State.Literal };
}

function entryValue(text: string, head: Literal | null, entry: Entry, list: 'meta' | 'link'): Reading {
  const found = head && entriesOf(text, head, list).find((one) => stringProp(text, one, entry.by).value === entry.is);

  return found ? stringProp(text, found, entry.holds) : { value: '', state: State.Absent };
}

const seoOpen = (text: string) => openOf(text, SEO_META);

const headOpen = (text: string) => openOf(text, HEAD);

const literalIn = (text: string, open: number | null): Literal | null => (open === null ? null : literalAt(text, open));

const present = (reading: Reading) => reading.state !== State.Absent;

function read(text: string): Readings {
  const out = absent();
  const seo = literalIn(text, seoOpen(text));
  const head = literalIn(text, headOpen(text));
  const first = (...options: Reading[]) => options.find(present) ?? options[0];
  out[SeoKey.Title] = first(stringProp(text, seo, 'title'), stringProp(text, head, 'title'));
  out[SeoKey.Description] = first(stringProp(text, seo, 'description'), entryValue(text, head, META[SeoKey.Description]!, 'meta'));
  out[SeoKey.OgTitle] = first(stringProp(text, seo, 'ogTitle'), entryValue(text, head, OG_TITLE, 'meta'));
  out[SeoKey.OgDescription] = first(stringProp(text, seo, 'ogDescription'), entryValue(text, head, OG_DESCRIPTION, 'meta'));
  out[SeoKey.Image] = first(stringProp(text, seo, 'ogImage'), entryValue(text, head, { by: 'property', is: 'og:image', holds: 'content' }, 'meta'));
  out[SeoKey.Video] = first(stringProp(text, seo, 'ogVideo'), entryValue(text, head, OG_VIDEO, 'meta'));
  out[SeoKey.Canonical] = entryValue(text, head, { by: 'rel', is: 'canonical', holds: 'href' }, 'link');
  const robots = first(stringProp(text, seo, 'robots'), entryValue(text, head, META[SeoKey.Noindex]!, 'meta'));
  out[SeoKey.Noindex] = robots.state === State.Literal ? { value: robots.value.includes(NOINDEX) ? NOINDEX_ON : '', state: State.Literal } : robots;

  return out;
}

function setString(text: string, open: number, key: string, value: string, unit: string): string | null {
  const literal = literalAt(text, open)!;
  const prop = propOf(literal, key);
  if (prop && stringOf(rawOf(text, prop)) === null) {
    return null;
  }
  if (!value) {
    return prop ? withoutProp(text, literal, prop) : text;
  }
  const mark = prop ? rawOf(text, prop).trim()[0] : quoteOf(text);
  const source = quoted(value, mark);

  return prop ? text.slice(0, prop.valueStart) + source + text.slice(prop.valueEnd) : withProp(text, literal, `${key}: ${source}`, unit);
}

function setEntry(text: string, open: number, list: 'meta' | 'link', entry: Entry, value: string, unit: string): string | null {
  const head = literalAt(text, open)!;
  const found = entriesOf(text, head, list).find((one) => stringProp(text, one, entry.by).value === entry.is);
  if (found) {
    return setString(text, found.open, entry.holds, value, unit);
  }
  if (!value) {
    return text;
  }
  const quote = quoteOf(text);
  const source = `{ ${entry.by}: ${quoted(entry.is, quote)}, ${entry.holds}: ${quoted(value, quote)} }`;
  const prop = propOf(head, list);
  if (!prop) {
    return withProp(text, head, `${list}: [${source}]`, unit);
  }
  const close = prop.valueEnd - 1;
  const empty = !text.slice(prop.valueStart + 1, close).trim();

  return text.slice(0, close) + (empty ? '' : ', ') + source + text.slice(close);
}

function ensureSeo(text: string): string {
  if (seoOpen(text) !== null) {
    return text;
  }
  const block = 'useSeoMeta({\n});';

  return inScript(text, block);
}

function inScript(text: string, block: string): string {
  const script = SCRIPT_SETUP.exec(text);
  if (!script) {
    return `<script setup>\n${block}\n</script>\n\n${text}`;
  }
  const close = text.indexOf('</script>', script.index);

  return `${text.slice(0, close)}${text.slice(0, close).endsWith('\n') ? '' : '\n'}${block}\n${text.slice(close)}`;
}

function ensureHead(text: string): string {
  return headOpen(text) !== null ? text : inScript(text, 'useHead({\n});');
}

function setSeoKeys(text: string, key: SeoKey, value: string, unit: string): string | null {
  let current: string | null = text;
  for (const name of SEO_KEYS[key]) {
    if (current === null) {
      return null;
    }
    const now: string = current;
    const open: number = seoOpen(now)!;
    const existing = propOf(literalAt(now, open)!, name);
    const skip = !existing && name === 'twitterImage' && !value;
    current = skip ? now : setString(now, open, name, value, unit);
  }

  return current;
}

const ALTERNATE: Partial<Record<SeoKey, { list: 'meta'; entry: Entry }>> = {
  [SeoKey.Description]: { list: 'meta', entry: META[SeoKey.Description]! },
  [SeoKey.OgTitle]: { list: 'meta', entry: OG_TITLE },
  [SeoKey.OgDescription]: { list: 'meta', entry: OG_DESCRIPTION },
  [SeoKey.Image]: { list: 'meta', entry: { by: 'property', is: 'og:image', holds: 'content' } },
  [SeoKey.Video]: { list: 'meta', entry: OG_VIDEO }
};

function usesHead(text: string, key: SeoKey): boolean {
  const seo = literalIn(text, seoOpen(text));
  const head = literalIn(text, headOpen(text));
  if (seo && SEO_KEYS[key].some((name) => propOf(seo, name))) {
    return false;
  }
  const alt = ALTERNATE[key];
  const inHead = alt && head && present(entryValue(text, head, alt.entry, 'meta'));

  return key === SeoKey.Title ? !!head && present(stringProp(text, head, 'title')) && !(seo && propOf(seo, 'title')) : !!inHead;
}

function setNoindex(text: string, value: string, unit: string): string | null {
  const on = value === NOINDEX_ON;
  const head = literalIn(text, headOpen(text));
  if (head && present(entryValue(text, head, META[SeoKey.Noindex]!, 'meta'))) {
    return setEntry(text, headOpen(text)!, 'meta', META[SeoKey.Noindex]!, on ? NOINDEX : '', unit);
  }
  const seo = literalIn(text, seoOpen(text));
  if (!on && !(seo && propOf(seo, 'robots'))) {
    return text;
  }

  return setString(ensureSeo(text), seoOpen(ensureSeo(text))!, 'robots', on ? NOINDEX : '', unit);
}

function apply(text: string, key: SeoKey, value: string, unit: string): string | null {
  if (key === SeoKey.Canonical) {
    const base = value ? ensureHead(text) : text;

    return headOpen(base) === null ? base : setEntry(base, headOpen(base)!, 'link', { by: 'rel', is: 'canonical', holds: 'href' }, value, unit);
  }
  if (key === SeoKey.Noindex) {
    return setNoindex(text, value, unit);
  }
  if (usesHead(text, key)) {
    const alt = ALTERNATE[key];

    return key === SeoKey.Title ? setString(text, headOpen(text)!, 'title', value, unit) : setEntry(text, headOpen(text)!, alt!.list, alt!.entry, value, unit);
  }
  const base = value || seoOpen(text) !== null ? ensureSeo(text) : text;

  return seoOpen(base) === null ? base : setSeoKeys(base, key, value, unit);
}

function write(text: string, changes: Changes): Wrote {
  let current = text;
  const unit = unitOf(text);
  for (const key of Object.values(SeoKey).filter((one) => changes[one] !== undefined)) {
    const next = apply(current, key, changes[key]!, unit);
    if (next === null) {
      return { ok: false, reason: REFUSED.dynamic };
    }
    current = next;
  }

  return { ok: true, text: current };
}

export const nuxtWriter: Writer = { read, write };
