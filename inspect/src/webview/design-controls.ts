import { colourOf } from '@feega/live-edit/token-colour';
import { Kind } from '@feega/live-edit/design-kind';
import { DEFAULT_THEME } from '@feega/live-edit/themes';
import type { DesignItem } from '../messages';
import { parseShadows } from './shadows';
import { Unit, UNITS_OF, parseLength } from './units';

export enum Control {
  Colour = 'colour',
  Font = 'font',
  Length = 'length',
  Shadow = 'shadow',
  Text = 'text'
}

type Entry = { control: Control; units?: string; reads: (value: string) => boolean };

const LIGHT_MODE = 'Light';
const LIGHT_THEME = 'light';
const FIRST_FAMILY = /^\s*(?:"[^"]*"|'[^']*'|[^,]+)/;
const QUOTES = /^["']|["']$/g;

const isColour = (value: string) => colourOf(value) !== null;
const isShadow = (value: string) => !value.includes('var(') && parseShadows(value).length > 0;
const isFont = (value: string) => !value.includes('var(') && familyOf(value) !== '';
const always = () => true;

const lengthIn = (kind: Kind) => (value: string) => {
  const length = parseLength(value, Unit.None);

  return length !== null && length.unit !== Unit.None && unitsOf(kind).includes(length.unit);
};

const ENTRIES: Record<Kind, Entry> = {
  [Kind.Colour]: { control: Control.Colour, reads: isColour },
  [Kind.Font]: { control: Control.Font, reads: isFont },
  [Kind.Shadow]: { control: Control.Shadow, reads: isShadow },
  [Kind.Size]: { control: Control.Length, units: 'font-size', reads: lengthIn(Kind.Size) },
  [Kind.Radius]: { control: Control.Length, units: 'radius', reads: lengthIn(Kind.Radius) },
  [Kind.Spacing]: { control: Control.Length, units: 'gap', reads: lengthIn(Kind.Spacing) },
  [Kind.TextStyle]: { control: Control.Text, reads: always },
  [Kind.Other]: { control: Control.Text, reads: always }
};

export const unitsOf = (kind: Kind): Unit[] => UNITS_OF[ENTRIES[kind].units ?? ''] ?? [];

export const modeOfTheme = (theme: string) => (theme === DEFAULT_THEME || theme === LIGHT_THEME ? LIGHT_MODE : theme.charAt(0).toUpperCase() + theme.slice(1));

export const valueIn = (item: DesignItem, mode: string) => item.modes?.[mode] ?? item.value;

export function controlOf(item: DesignItem, mode: string): Control {
  const entry = ENTRIES[item.kind];

  return entry.reads(valueIn(item, mode)) ? entry.control : Control.Text;
}

export const familyOf = (stack: string) => (FIRST_FAMILY.exec(stack)?.[0] ?? '').trim().replace(QUOTES, '');

export const withFamily = (stack: string, family: string) => `'${family}'${stack.slice(FIRST_FAMILY.exec(stack)?.[0].length ?? 0)}`;
