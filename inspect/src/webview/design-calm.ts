import type { DesignItem } from '../messages';
import { valueIn } from './design-controls';

export enum Family {
  Main = 'main',
  Text = 'text',
  Surfaces = 'surfaces',
  Lines = 'lines',
  Warnings = 'warnings'
}

const FAMILY_ORDER = Object.values(Family);
const PREFIX = /^--(color-)?/;

type Known = { label: string; family: Family };

const KNOWN: Record<string, Known> = {
  primary: { label: 'main', family: Family.Main },
  'primary-foreground': { label: 'text on main', family: Family.Text },
  secondary: { label: 'second', family: Family.Main },
  'secondary-foreground': { label: 'text on second', family: Family.Text },
  accent: { label: 'accent', family: Family.Main },
  'accent-foreground': { label: 'text on accent', family: Family.Text },
  foreground: { label: 'text', family: Family.Text },
  'muted-foreground': { label: 'muted text', family: Family.Text },
  'card-foreground': { label: 'text on cards', family: Family.Text },
  'popover-foreground': { label: 'text on menus', family: Family.Text },
  background: { label: 'background', family: Family.Surfaces },
  card: { label: 'cards', family: Family.Surfaces },
  popover: { label: 'menus', family: Family.Surfaces },
  muted: { label: 'muted', family: Family.Surfaces },
  border: { label: 'borders', family: Family.Lines },
  input: { label: 'fields', family: Family.Lines },
  ring: { label: 'focus ring', family: Family.Lines },
  destructive: { label: 'warning', family: Family.Warnings },
  'destructive-foreground': { label: 'text on warning', family: Family.Warnings }
};

const WARNING_WORDS = /destructive|danger|error|warn|success/;
const TEXT_WORDS = /foreground|text|ink/;
const LINE_WORDS = /border|line|divider|ring|outline/;
const SURFACE_WORDS = /background|surface|card|panel|muted|popover/;

export const baseOf = (token: string): string => token.replace(PREFIX, '');

const familyOf = (base: string): Family => {
  if (KNOWN[base]) {
    return KNOWN[base].family;
  }
  if (WARNING_WORDS.test(base)) {
    return Family.Warnings;
  }
  if (LINE_WORDS.test(base)) {
    return Family.Lines;
  }
  if (TEXT_WORDS.test(base)) {
    return Family.Text;
  }

  return SURFACE_WORDS.test(base) ? Family.Surfaces : Family.Main;
};

const sharedPrefixOf = (bases: string[]): string => {
  const first = bases[0]?.split('-')[0] ?? '';

  return first && bases.length > 1 && bases.every((base) => base.startsWith(`${first}-`)) ? `${first}-` : '';
};

const strip = (base: string, prefix: string): string => base.slice(prefix.length);

export const nameOf = (token: string, prefix = ''): string => {
  const base = strip(baseOf(token), prefix);

  return KNOWN[base]?.label ?? base.replace(/-/g, ' ');
};

const TRANSLUCENT = /^#[0-9a-f]{3}[0-8a-e]$|^#[0-9a-f]{6}[0-8a-e][0-9a-f]$|^transparent$|^(rgba|hsla)\(.*(,|\/)\s*(0?\.\d+|0)%?\s*\)$|^(rgb|hsl)\(.*\/\s*(0?\.\d+|\d{1,2}%)\s*\)$/i;

export const seeThrough = (value: string): boolean => TRANSLUCENT.test(value.trim());

export const FALLBACK_BEHIND = '#0e0e0e';

export const behindOf = (items: DesignItem[], mode: string, paint: (item: DesignItem) => string): string => {
  const own = items.find((item) => /^(background|bg)$/.test(strip(baseOf(item.token ?? ''), sharedPrefixOf(items.map((one) => baseOf(one.token ?? ''))))));
  const value = own ? paint(own) : FALLBACK_BEHIND;

  return seeThrough(value) || value.startsWith('var(') ? FALLBACK_BEHIND : value;
};

export type Shade = { item: DesignItem; name: string; tokens: string[] };
export type Shades = { family: Family; shades: Shade[] };

export const shadesOf = (items: DesignItem[], mode: string): Shades[] => {
  const merged = new Map<string, Shade>();
  const prefix = sharedPrefixOf(items.map((item) => baseOf(item.token ?? item.value)));
  for (const item of items) {
    const token = item.token ?? item.value;
    const key = `${strip(baseOf(token), prefix)}|${valueIn(item, mode)}`;
    const seen = merged.get(key);
    if (seen) {
      seen.tokens.push(token);
      continue;
    }
    merged.set(key, { item, name: nameOf(token, prefix), tokens: [token] });
  }

  return FAMILY_ORDER.map((family) => ({ family, shades: [...merged.values()].filter((shade) => familyOf(strip(baseOf(shade.tokens[0]), prefix)) === family) })).filter((one) => one.shades.length);
};

export const handLabel = (count: number): string => (count === 1 ? 'one colour is written by hand, use one of yours?' : `${count} colours are written by hand, use ones of yours?`);

export const HAND_PROMPT = 'Some colours in this project are written by hand. Replace each with the closest colour variable the design system already has.';
