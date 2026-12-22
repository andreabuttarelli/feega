const PROPERTIES = new Set([
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset',
  'opacity', 'clip-rule', 'clip-path', 'mask', 'filter', 'display', 'visibility', 'isolation', 'mix-blend-mode', 'stop-color', 'stop-opacity', 'vector-effect',
  'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'text-decoration', 'dominant-baseline'
]);
const SELECTOR = /^(\*|[A-Za-z][\w-]*)?((?:\.[\w-]+|#[\w-]+)*)$/;
const SIMPLE_VALUE = /^[\p{L}\p{N}\s#.,%()'+-]+$/u;
const URL_CALL = /url\(([^)]*)\)/gi;
const FRAGMENT = /^#[\w.-]+$/;
const BLOCK = /([^{}]+)\{([^{}]*)\}/g;
const COMMENT = /\/\*[\s\S]*?\*\//g;
const AT_STATEMENT = /@[^;{}]*;/g;
const WRAPPER = /<!\[CDATA\[|\]\]>/g;
const IMPORTANT = /\s*!important\s*$/i;
const ID_WEIGHT = 100;
const CLASS_WEIGHT = 10;
const TYPE_WEIGHT = 1;
const MAX_VALUE = 200;

type Selector = { type: string; classes: string[]; id: string; weight: number };
export type SvgRule = { selector: Selector; declarations: [string, string][]; order: number };
export type SvgTarget = { name: string; id: string; classes: string[] };

function selectorOf(text: string): Selector | null {
  const match = SELECTOR.exec(text.trim());
  if (!match || !text.trim()) {
    return null;
  }

  const parts = match[2].match(/[.#][\w-]+/g) ?? [];
  const classes = parts.filter((p) => p.startsWith('.')).map((p) => p.slice(1));
  const ids = parts.filter((p) => p.startsWith('#')).map((p) => p.slice(1));

  return ids.length > 1 ? null : { type: match[1] && match[1] !== '*' ? match[1] : '', classes, id: ids[0] ?? '', weight: ids.length * ID_WEIGHT + classes.length * CLASS_WEIGHT + (match[1] && match[1] !== '*' ? TYPE_WEIGHT : 0) };
}

function valueIsPlain(value: string): boolean {
  if (!value || value.length > MAX_VALUE || !SIMPLE_VALUE.test(value.replace(URL_CALL, 'url(#x)'))) {
    return false;
  }

  return [...value.matchAll(URL_CALL)].every((m) => FRAGMENT.test(m[1].trim()));
}

function declarationsOf(body: string): [string, string][] {
  const kept: [string, string][] = [];
  for (const part of body.split(';')) {
    const colon = part.indexOf(':');
    const property = part.slice(0, colon).trim().toLowerCase();
    const value = part.slice(colon + 1).replace(IMPORTANT, '').trim();
    if (colon > 0 && PROPERTIES.has(property) && valueIsPlain(value)) {
      kept.push([property, value]);
    }
  }

  return kept;
}

export function rulesOf(css: string): SvgRule[] {
  const rules: SvgRule[] = [];
  const text = css.replace(WRAPPER, '').replace(COMMENT, '').replace(AT_STATEMENT, '');
  for (const [, selectors, body] of text.matchAll(BLOCK)) {
    const declarations = declarationsOf(body);
    for (const raw of selectors.split(',')) {
      const selector = selectorOf(raw);
      if (selector && declarations.length) {
        rules.push({ selector, declarations, order: rules.length });
      }
    }
  }

  return rules;
}

const matches = ({ selector }: SvgRule, target: SvgTarget) =>
  (!selector.type || selector.type === target.name) && (!selector.id || selector.id === target.id) && selector.classes.every((c) => target.classes.includes(c));

export function declaredFor(rules: SvgRule[], target: SvgTarget): Map<string, string> {
  const applied = new Map<string, string>();
  const ordered = rules.filter((rule) => matches(rule, target)).sort((a, b) => a.selector.weight - b.selector.weight || a.order - b.order);
  for (const rule of ordered) {
    for (const [property, value] of rule.declarations) {
      applied.set(property, value);
    }
  }

  return applied;
}
