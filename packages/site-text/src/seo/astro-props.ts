import { decodeEntities, flat } from '../flat';
import { absent, KEYS, NOINDEX_ON, REFUSED, SeoKey, State, type Changes, type Readings, type Wrote, type Writer } from './model';
import { attrOf } from './tags';

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;
const COMPONENT = /<([A-Z][\w.]*)\b(?:"[^"]*"|'[^']*'|\{[^}]*\}|[^>"'{])*>/;
const BOOLEAN = (name: string) => new RegExp(`(\\s)${name}(?=[\\s/>])(?!\\s*=)`);

const NAMES: Record<SeoKey, string[]> = {
  [SeoKey.Title]: ['title'],
  [SeoKey.Description]: ['description'],
  [SeoKey.OgTitle]: ['ogTitle', 'og_title'],
  [SeoKey.OgDescription]: ['ogDescription', 'og_description'],
  [SeoKey.Image]: ['image', 'ogImage', 'og_image', 'socialImage'],
  [SeoKey.Video]: ['video', 'ogVideo', 'og_video'],
  [SeoKey.Canonical]: ['canonical', 'canonicalURL'],
  [SeoKey.Noindex]: ['noindex', 'noIndex']
};

type Root = { at: number; tag: string };

function rootOf(text: string): Root | null {
  const front = FRONTMATTER.exec(text)?.[0].length ?? 0;
  const found = COMPONENT.exec(text.slice(front));

  return found ? { at: front + found.index, tag: found[0] } : null;
}

function nameIn(tag: string, key: SeoKey): string | null {
  return NAMES[key].find((name) => attrOf(tag, name) || BOOLEAN(name).test(tag)) ?? null;
}

function read(text: string): Readings {
  const out = absent();
  const root = rootOf(text);
  if (!root) {
    return out;
  }
  for (const key of KEYS) {
    const name = nameIn(root.tag, key);
    if (!name) {
      continue;
    }
    const attr = attrOf(root.tag, name);
    if (key === SeoKey.Noindex) {
      out[key] = { value: !attr || attr.value === 'true' ? NOINDEX_ON : '', state: attr?.computed && attr.value !== 'true' ? State.Dynamic : State.Literal };
      continue;
    }
    out[key] = attr!.computed ? { value: '', state: State.Dynamic } : { value: flat(decodeEntities(attr!.value)), state: State.Literal };
  }

  return out;
}

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/[{}]/g, (char) => `&#${char.charCodeAt(0)};`);

function setKey(root: string, key: SeoKey, value: string): string | null {
  const name = nameIn(root, key);
  const attr = name ? attrOf(root, name) : null;
  if (key === SeoKey.Noindex) {
    return setFlag(root, name, value === NOINDEX_ON);
  }
  if (attr?.computed) {
    return null;
  }
  if (attr) {
    const next = attr.quote === '{' ? `{'${value.replace(/['\\]/g, '\\$&')}'}` : `${attr.quote}${escape(value)}${attr.quote}`;

    return value ? root.slice(0, attr.at) + next + root.slice(attr.end) : removed(root, attr.at - 1 - (root.slice(0, attr.at).match(/\s(\w+)\s*=\s*$/)?.[1].length ?? 0), attr.end);
  }

  return value ? added(root, `${NAMES[key][0]}="${escape(value)}"`) : root;
}

function setFlag(root: string, name: string | null, on: boolean): string {
  if (!on) {
    return name ? root.replace(new RegExp(`\\s${name}(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|\\{[^}]*\\}))?(?=[\\s/>])`), '') : root;
  }

  return name ? root : added(root, NAMES[SeoKey.Noindex][0]);
}

function removed(root: string, from: number, end: number): string {
  return root.slice(0, from) + root.slice(end);
}

function added(root: string, attr: string): string {
  const tail = root.endsWith('/>') ? 2 : 1;
  const body = root.slice(0, root.length - tail);
  const lines = body.split('\n');
  if (lines.length > 1) {
    const indent = lines[1].match(/^[ \t]*/)![0];
    const closing = body.match(/\n([ \t]*)$/);

    return closing ? `${body.slice(0, body.length - closing[0].length)}\n${indent}${attr}\n${closing[1]}${root.slice(root.length - tail)}` : `${body}\n${indent}${attr}${root.slice(root.length - tail)}`;
  }

  return `${body.replace(/\s+$/, '')} ${attr}${tail === 2 ? ' />' : '>'}`;
}

function write(text: string, changes: Changes): Wrote {
  const root = rootOf(text);
  if (!root) {
    return { ok: false, reason: REFUSED.nowhere };
  }
  let tag = root.tag;
  for (const key of KEYS.filter((one) => changes[one] !== undefined)) {
    const next = setKey(tag, key, changes[key]!);
    if (next === null) {
      return { ok: false, reason: REFUSED.dynamic };
    }
    tag = next;
  }

  return { ok: true, text: text.slice(0, root.at) + tag + text.slice(root.at + root.tag.length) };
}

export const astroPropsWriter: Writer = { read, write };

