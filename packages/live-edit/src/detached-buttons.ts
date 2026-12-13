import type { Sheet } from './css-tokens';
import { blanked, placer, stylesIn } from './design-system';
import { colourOf } from './token-colour';
import { contextOf, isExcepted, type Exception } from './unlinked-colours';

export type Reference = { name: string; kind: 'component' | 'class'; uses: number; variants: string[]; importFrom: string | null };

export type Difference = { prop: string; found: string; expected: string };

export type Detached = { file: string; line: number; col: number; tag: string; label: string; variant: string | null; differences: Difference[]; context: string };

export type ButtonReport = { reference: Reference | null; detached: Detached[]; excepted: number };

type Props = Record<string, string>;

type Element = { tag: string; classes: string[]; attributes: string; file: string; offset: number; label: string; inline: string };

const MARKUP_FILE = /\.(svelte|vue|astro|html|jsx|tsx)$/;
const ATTRIBUTES = String.raw`(?:[^<>"'{}]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*`;
const OPEN_TAG = new RegExp(String.raw`<([A-Za-z][\w.]*)(\s${ATTRIBUTES})?>`, 'g');
const COMPONENT_NAME = /^(?:\w*Button|Btn)$/;
const BUTTON_CLASS = /^(btn|button)(?:[-_][\w-]+)?$/;
const LOOKS_LIKE_BUTTON = /(?:^|[-_])(btn|button|cta)(?:[-_]|$)/;
const CLASS_VALUE = /\b(?:class|className)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{`([^`]*)`\}|\{"([^"]*)"\}|\{'([^']*)'\})/;
const STYLE_VALUE = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const VARIANT_VALUE = /\bvariant\s*=\s*(?:"([^"]*)"|'([^']*)'|\{"([^"]*)"\}|\{'([^']*)'\})/;
const ROLE_BUTTON = /\brole\s*=\s*["']button["']/;
const RULE = /([^{}]+)\{([^{}]*)\}/g;
const DECLARATION = /([\w-]+)\s*:\s*([^;{}]+)/g;
const LABEL_MAX = 40;
const MIN_USES = 2;

const PROPS: Record<string, string> = { padding: 'padding', 'border-radius': 'radius', background: 'colour', 'background-color': 'colour', color: 'text', 'font-size': 'font', 'font-weight': 'weight', 'font-family': 'family' };
const COMPARED = ['padding', 'radius', 'colour', 'text', 'font', 'weight', 'family'];

const first = (m: RegExpExecArray | null) => m?.slice(1).find((v) => v !== undefined) ?? '';
const normal = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

function propsOf(body: string): Props {
  const props: Props = {};
  for (const m of blanked(body).matchAll(DECLARATION)) {
    const key = PROPS[m[1]];
    if (key) {
      props[key] = normal(m[2]);
    }
  }

  return props;
}

function elementsIn(file: Sheet): Element[] {
  return [...file.text.matchAll(OPEN_TAG)].map((m) => {
    const attributes = m[2] ?? '';
    const after = file.text.slice(m.index! + m[0].length);
    const text = after.slice(0, after.indexOf('<') < 0 ? undefined : after.indexOf('<')).trim().slice(0, LABEL_MAX);

    return { tag: m[1], classes: first(CLASS_VALUE.exec(attributes)).split(/\s+/).filter(Boolean), attributes, file: file.path, offset: m.index!, label: text.replace(/\{[^}]*\}/g, '').trim(), inline: first(STYLE_VALUE.exec(attributes)) };
  });
}

function rulesIn(files: Sheet[]): { file: string; selector: string; props: Props }[] {
  return files.flatMap((file) => stylesIn(file.path, file.text).flatMap(({ css }) => [...blanked(css).matchAll(RULE)].map((m) => ({ file: file.path, selector: m[1].trim().replace(/\s+/g, ' '), props: propsOf(m[2]) }))));
}

function winnerOf(elements: Element[]): { name: string; kind: 'component' | 'class'; uses: number } | null {
  const counts = new Map<string, { kind: 'component' | 'class'; uses: number }>();
  for (const el of elements) {
    const names = COMPONENT_NAME.test(el.tag) ? [[el.tag, 'component' as const]] : [...new Set(el.classes.map((c) => BUTTON_CLASS.exec(c)?.[1]).filter((c): c is string => Boolean(c)))].map((c) => [c, 'class' as const]);
    for (const [name, kind] of names) {
      counts.set(name, { kind, uses: (counts.get(name)?.uses ?? 0) + 1 });
    }
  }
  const [best] = [...counts].sort((a, b) => b[1].uses - a[1].uses);

  return best && best[1].uses >= MIN_USES ? { name: best[0], ...best[1] } : null;
}

const isButtonLike = (el: Element) => el.tag === 'button' || ROLE_BUTTON.test(el.attributes) || (el.tag === 'a' && el.classes.some((c) => LOOKS_LIKE_BUTTON.test(c)));

function variantsOf(name: string, kind: 'component' | 'class', files: Sheet[], elements: Element[]): Record<string, Props> {
  const own = kind === 'component' ? files.filter((f) => new RegExp(String.raw`(?:^|/)${name}\.\w+$`).test(f.path)) : files;
  const rules = rulesIn(own);
  const baseSelector = kind === 'component' ? /^(?:button|:root|\.\w+)?$/ : new RegExp(String.raw`^\.${name}$`);
  const base = Object.assign({}, ...rules.filter((r) => (kind === 'component' ? r.selector === 'button' : baseSelector.test(r.selector))).map((r) => r.props));
  const named = kind === 'component' ? new Set(elements.filter((e) => e.tag === name).map((e) => first(VARIANT_VALUE.exec(e.attributes))).filter(Boolean)) : new Set<string>();
  const variants: Record<string, Props> = {};
  for (const rule of rules) {
    const classes = [...rule.selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
    const label = kind === 'class' ? classes.find((c) => c !== name && c.startsWith(`${name}-`)) : classes[0];
    if (label && !(kind === 'component' && rule.selector === 'button') && (kind === 'class' || named.has(label) || own.length)) {
      variants[label] = { ...base, ...variants[label], ...rule.props };
    }
  }
  for (const label of named) {
    variants[label] ??= { ...base };
  }

  return variants;
}

function usedVariants(name: string, elements: Element[]): string[] {
  const counts = new Map<string, number>();
  for (const el of elements.filter((e) => e.tag === name)) {
    const v = first(VARIANT_VALUE.exec(el.attributes));
    if (v) {
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
  }

  return [...counts].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

const TOKEN = /(--[\w-]+)\s*:\s*([^;{}]+)/g;
const VAR = /^var\(\s*(--[\w-]+)\s*\)$/;

const tokensOf = (files: Sheet[]): Map<string, string> => new Map(files.flatMap((f) => stylesIn(f.path, f.text).flatMap(({ css }) => [...blanked(css).matchAll(TOKEN)].map((m): [string, string] => [m[1], m[2].trim()]))));

const canon = (value: string, tokens: Map<string, string>) => {
  const name = VAR.exec(value.trim())?.[1];
  const resolved = name ? (tokens.get(name) ?? value) : value;

  return colourOf(resolved) ?? normal(resolved);
};

function differencesOf(found: Props, expected: Props, tokens: Map<string, string>): Difference[] {
  return COMPARED.filter((prop) => expected[prop] !== undefined && found[prop] !== undefined && canon(found[prop], tokens) !== canon(expected[prop], tokens)).map((prop) => ({ prop, found: found[prop], expected: expected[prop] }));
}

export function scanButtons(files: Sheet[], exceptions: Exception[]): ButtonReport {
  const markup = files.filter((f) => MARKUP_FILE.test(f.path));
  const elements = markup.flatMap(elementsIn);
  const winner = winnerOf(elements);
  if (!winner) {
    return { reference: null, detached: [], excepted: 0 };
  }
  const variants = variantsOf(winner.name, winner.kind, files, elements);
  const used = usedVariants(winner.name, elements);
  const names = [...new Set([...used, ...Object.keys(variants)])];
  const rules = rulesIn(files);
  const tokens = tokensOf(files);
  const importFrom = new RegExp(String.raw`import\s+(?:${winner.name}|\{[^}]*\b${winner.name}\b[^}]*\})\s+from\s+['"]([^'"]+)['"]`).exec(markup.map((f) => f.text).join('\n'))?.[1] ?? null;
  const detached: Detached[] = [];
  let excepted = 0;

  for (const file of markup) {
    const place = placer(file.text);
    const own = rulesIn([file]);
    const isComponentFile = winner.kind === 'component' && new RegExp(String.raw`(?:^|/)${winner.name}\.\w+$`).test(file.path);
    for (const el of elementsIn(file).filter((e) => isButtonLike(e) && !isComponentFile && !(winner.kind === 'class' && e.classes.some((c) => BUTTON_CLASS.exec(c)?.[1] === winner.name)))) {
      const context = contextOf(file.text, el.offset);
      if (isExcepted(exceptions, file.path, context, `<${el.tag}`)) {
        excepted++;
        continue;
      }
      const found: Props = Object.assign({}, ...el.classes.flatMap((c) => [...own, ...rules].filter((r) => r.selector === `.${c}`).map((r) => r.props)), propsOf(el.inline));
      const ranked = names.map((name) => ({ name, differences: differencesOf(found, variants[name] ?? {}, tokens) })).sort((a, b) => a.differences.length - b.differences.length || used.indexOf(a.name) - used.indexOf(b.name));
      const nearest = ranked[0];
      detached.push({ file: file.path, ...place(el.offset), tag: el.tag, label: el.label, variant: nearest?.name ?? null, differences: nearest?.differences ?? [], context });
    }
  }

  return { reference: { name: winner.name, kind: winner.kind, uses: winner.uses, variants: names, importFrom }, detached, excepted };
}
