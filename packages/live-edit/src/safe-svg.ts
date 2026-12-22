import { declaredFor, rulesOf, type SvgRule } from './svg-styles';

const ELEMENTS = new Set([
  'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'symbol', 'use', 'pattern', 'text', 'tspan', 'title', 'desc', 'marker',
  'image', 'filter', 'feBlend', 'feColorMatrix', 'feComposite', 'feFlood', 'feGaussianBlur', 'feMerge', 'feMergeNode', 'feOffset', 'feDropShadow', 'feMorphology', 'feTurbulence', 'feDisplacementMap'
]);
const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[!?][^>]*>|<\/?[A-Za-z][^\s/>]*(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</g;
const TAG = /^<(\/?)([A-Za-z][^\s/>]*)([\s\S]*?)(\/?)>$/;
const ATTRIBUTE = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const ATTRIBUTE_NAME = /^[A-Za-z_:][\w:.-]*$/;
const FRAGMENT = /^#[\w.-]+$/;
const RASTER_DATA_URL = /^data:image\/(png|jpe?g|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/i;
const STYLE_ELEMENT = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
const UNSAFE_STYLE = /[&\\]|url\s*\(|expression|javascript|@import|behavior|binding/i;
const LINK_ATTRIBUTES = new Set(['href', 'xlink:href']);
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '{': '&#123;', '}': '&#125;', '`': '&#96;' };

const escaped = (text: string, pattern: RegExp) => text.replace(pattern, (c) => ESCAPES[c]);
const textOf = (text: string) => escaped(text.replace(/&(?!(?:#\d+|#x[\da-f]+|[a-z]+);)/gi, '&amp;'), /[<>{}`]/g);
const valueOf = (value: string) => escaped(value.replace(/&(?!(?:#\d+|#x[\da-f]+|[a-z]+);)/gi, '&amp;'), /["<>{}`]/g);

const isKeptLink = (element: string, value: string) => FRAGMENT.test(value) || (element === 'image' && RASTER_DATA_URL.test(value));

function attributesOf(element: string, raw: string, rules: SvgRule[]): string {
  const kept: string[] = [];
  const own = new Map<string, string>();
  for (const [, name, double, single, bare] of raw.matchAll(ATTRIBUTE)) {
    const value = double ?? single ?? bare ?? '';
    if (!ATTRIBUTE_NAME.test(name) || /^on/i.test(name)) {
      continue;
    }
    if (LINK_ATTRIBUTES.has(name.toLowerCase()) && !isKeptLink(element, value)) {
      continue;
    }
    if (name.toLowerCase() === 'style' && UNSAFE_STYLE.test(value)) {
      continue;
    }
    if (/^(src|action|formaction|srcdoc|data)$/i.test(name)) {
      continue;
    }
    own.set(name, value);
    kept.push(double === undefined && single === undefined && bare === undefined ? name : `${name}="${valueOf(value)}"`);
  }

  const target = { name: element, id: own.get('id') ?? '', classes: (own.get('class') ?? '').split(/\s+/).filter(Boolean) };
  const declared = declaredFor(rules, target);
  const styled = kept.filter((entry) => !declared.has(entry.split('=')[0]));
  for (const [property, value] of declared) {
    styled.push(`${property}="${valueOf(value)}"`);
  }

  return styled.length ? ` ${styled.join(' ')}` : '';
}

export function safeSvg(markup: string): string {
  const rules = rulesOf([...markup.matchAll(STYLE_ELEMENT)].map((m) => m[1]).join('\n'));
  const out: string[] = [];
  const skipping: string[] = [];
  for (const token of markup.match(TOKEN) ?? []) {
    const tag = TAG.exec(token);
    if (!tag) {
      if (!skipping.length && !token.startsWith('<')) {
        out.push(textOf(token));
      }
      continue;
    }

    const [, closing, name, raw, selfClosing] = tag;
    if (skipping.length) {
      if (closing && name === skipping.at(-1)) {
        skipping.pop();
      } else if (!closing && !selfClosing && name === skipping.at(-1)) {
        skipping.push(name);
      }
      continue;
    }
    if (!ELEMENTS.has(name)) {
      if (!closing && !selfClosing) {
        skipping.push(name);
      }
      continue;
    }

    out.push(closing ? `</${name}>` : `<${name}${attributesOf(name, raw, rules)}${selfClosing}>`);
  }

  return out.join('');
}
