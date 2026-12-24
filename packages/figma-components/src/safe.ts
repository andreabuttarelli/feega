const IDENT_MAX = 48;
const WORD = /[A-Za-z0-9]+/g;
const RESERVED = new Set(['class', 'default', 'delete', 'new', 'function', 'var', 'let', 'const', 'import', 'export', 'this', 'null', 'true', 'false', 'for', 'if', 'in', 'of', 'switch', 'return', 'void', 'with', 'yield', 'await', 'enum', 'children', 'rest', 'style', 'key', 'ref']);

const CSS_PROPERTIES = new Set([
  'display', 'flex-direction', 'flex-wrap', 'flex', 'gap', 'grid-template-columns', 'max-width', 'margin', 'object-fit', 'list-style', 'text-decoration', 'row-gap', 'column-gap', 'justify-content', 'align-items', 'align-self',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'width', 'height', 'min-width', 'min-height',
  'background-color', 'background-image', 'background-size', 'background-position', 'color', 'border', 'border-color', 'border-radius', 'outline', 'outline-offset', 'box-shadow', '-webkit-text-stroke', 'paint-order', 'opacity', 'position', 'left', 'top',
  'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'white-space', 'box-sizing', 'cursor', 'overflow', 'transform', 'transform-origin'
]);

const CSS_VALUE_CHARS = /^[#A-Za-z0-9.,%()\s\-"/]+$/;
const ASSET_PATH = /^\/[A-Za-z0-9\-/]{1,200}\.(?:png|jpe?g|gif|webp)$/;
const ASSET_URL = /url\("\/[A-Za-z0-9\-/]{1,200}\.(?:png|jpe?g|gif|webp)"\)/g;
export const IMAGE_REF = /^[A-Za-z0-9]{1,64}$/;
const CSS_VALUE_BANNED = /url\s*\(|expression|javascript|import|\/\*|\\|@|;|\{|\}|<|>/i;
const FONT_FAMILY = /^[A-Za-z0-9][A-Za-z0-9 \-]{0,63}$/;
const PATH_SEGMENT = /^[A-Za-z0-9_-]{1,64}(\.svelte)?$/;
const TOKEN_NAME = /^--[A-Za-z0-9_-]{1,64}$/;
const VALUE_MAX = 400;
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9eE\s,.\-+]{1,20000}$/;
const PAINT_HEX = /^#[0-9a-f]{6}$/;
const ALIASES = ['@/', '$lib/', '~/'];

const words = (text: string): string[] => text.normalize('NFKD').match(WORD) ?? [];

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

export function pascal(name: string, fallback: string): string {
  const joined = words(name).map(capital).join('').slice(0, IDENT_MAX);
  if (!joined) {
    return fallback;
  }

  return /^[0-9]/.test(joined) ? `${fallback}${joined}` : joined;
}

export function camel(label: string, fallback: string): string {
  const [first = '', ...rest] = words(label.replace(/#.*$/, ''));
  const joined = (first.toLowerCase() + rest.map(capital).join('')).slice(0, IDENT_MAX);
  if (!joined || /^[0-9]/.test(joined)) {
    return fallback;
  }

  return RESERVED.has(joined) ? `${joined}Value` : joined;
}

export function slug(text: string, fallback: string): string {
  return words(text).join('-').toLowerCase().slice(0, IDENT_MAX) || fallback;
}

export function cssProperty(property: string): string | null {
  return CSS_PROPERTIES.has(property) ? property : null;
}

export function cssValue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > VALUE_MAX || !CSS_VALUE_CHARS.test(trimmed) || CSS_VALUE_BANNED.test(trimmed.replace(ASSET_URL, ''))) {
    return null;
  }

  return trimmed;
}

const FALLBACKS: [RegExp, string][] = [
  [/mono|code|courier|consolas/i, 'ui-monospace, monospace'],
  [/(^|\s)serif|times|georgia|garamond|playfair|merriweather|lora|baskerville/i, 'serif'],
  [/^(sf pro|sf ui|san francisco|\.sf|helvetica neue|segoe)/i, 'system-ui, sans-serif']
];
const SANS = 'sans-serif';

const fallbackOf = (name: string): string => FALLBACKS.find(([pattern]) => pattern.test(name))?.[1] ?? SANS;

export function fontFamily(name: string): string | null {
  const clean = name.trim();

  return FONT_FAMILY.test(clean) ? `"${clean}", ${fallbackOf(clean)}` : null;
}

export function tokenName(name: string): string | null {
  return TOKEN_NAME.test(name) ? name : null;
}

export function importPath(path: string): string | null {
  const alias = ALIASES.find((prefix) => path.startsWith(prefix));
  const segments = (alias ? path.slice(alias.length) : path).split('/');
  const relative = segments[0] === '.' || segments[0] === '..';
  const named = (relative ? segments.slice(1) : segments).filter((segment) => segment !== '');
  if (named.length === 0 || !named.every((segment) => PATH_SEGMENT.test(segment))) {
    return null;
  }

  return path;
}

export function literal(text: string): string {
  return JSON.stringify(text).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export const assetUrl = (url: string): string | null => (ASSET_PATH.test(url) ? url : null);

export const pathData = (data: string): string | null => (PATH_DATA.test(data) ? data.trim() : null);

export const hexColour = (value: string): string | null => (PAINT_HEX.test(value) ? value : null);
