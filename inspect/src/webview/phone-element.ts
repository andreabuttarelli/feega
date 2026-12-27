import { CSS_ROWS, Control, ROWS, Section, type Row } from './controls';
import { parseShadows, shadowCss } from './shadows';
import { Role, roleOf, sectionsOf, type Element } from './roles';

export enum Kind {
  Heading = 'heading',
  Text = 'text',
  Button = 'button',
  Link = 'link',
  Image = 'image',
  Icon = 'icon',
  Field = 'field',
  List = 'list',
  Box = 'box'
}

export enum Tile {
  Colour = 'colour',
  Text = 'text',
  Size = 'size',
  Space = 'space',
  Corners = 'corners',
  Image = 'image',
  Link = 'link',
  Background = 'background',
  Effects = 'effects',
  Layout = 'layout',
  More = 'more'
}

export enum Own {
  Structure = 'structure',
  All = 'all'
}

export enum Place {
  Sheet = 'sheet',
  Column = 'column'
}

export type Scope = { label: string; all: boolean; onall: () => void; onthis: () => void };

export const scopeLabel = (device: string | undefined) => (!device || /px$/.test(device) ? 'this size only' : `${device.toLowerCase()} only`);

export enum Detent {
  Low = 'low',
  Tall = 'tall',
  Closed = 'closed'
}

export const PULL_PX = 60;
export const EDGE_PX = 16;

const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

const BY_TAG: Record<string, Kind> = { button: Kind.Button, a: Kind.Link, ul: Kind.List, ol: Kind.List };

const BY_ROLE: Record<Role, Kind> = {
  [Role.Text]: Kind.Text,
  [Role.Container]: Kind.Box,
  [Role.Media]: Kind.Image,
  [Role.Icon]: Kind.Icon,
  [Role.Input]: Kind.Field,
  [Role.Head]: Kind.Box,
  [Role.Page]: Kind.Box
};

const NAMES: Record<Kind, string> = {
  [Kind.Heading]: 'heading',
  [Kind.Text]: 'text',
  [Kind.Button]: 'button',
  [Kind.Link]: 'link',
  [Kind.Image]: 'image',
  [Kind.Icon]: 'icon',
  [Kind.Field]: 'field',
  [Kind.List]: 'list',
  [Kind.Box]: 'section'
};

const WORDS = [Tile.Colour, Tile.Text, Tile.Space, Tile.Size, Tile.Corners, Tile.Background, Tile.Effects, Tile.More];

const TILES: Record<Kind, Tile[]> = {
  [Kind.Heading]: WORDS,
  [Kind.Text]: WORDS,
  [Kind.List]: WORDS,
  [Kind.Field]: WORDS,
  [Kind.Button]: [Tile.Colour, Tile.Text, Tile.Space, Tile.Size, Tile.Corners, Tile.Effects, Tile.Layout, Tile.More],
  [Kind.Link]: [Tile.Link, Tile.Colour, Tile.Text, Tile.Space, Tile.Size, Tile.Background, Tile.Effects, Tile.More],
  [Kind.Image]: [Tile.Image, Tile.Size, Tile.Corners, Tile.Space, Tile.Effects, Tile.More],
  [Kind.Icon]: [Tile.Colour, Tile.Size, Tile.Space, Tile.Background, Tile.Effects, Tile.More],
  [Kind.Box]: [Tile.Colour, Tile.Layout, Tile.Space, Tile.Size, Tile.Corners, Tile.Text, Tile.Effects, Tile.More]
};

const COLOUR_ROW: Record<Kind, string> = {
  [Kind.Heading]: 'color',
  [Kind.Text]: 'color',
  [Kind.Link]: 'color',
  [Kind.Field]: 'color',
  [Kind.List]: 'color',
  [Kind.Button]: 'fill',
  [Kind.Box]: 'fill',
  [Kind.Image]: 'fill',
  [Kind.Icon]: 'icon-colour'
};

const TILE_ROWS: Record<Tile, string[]> = {
  [Tile.Colour]: [],
  [Tile.Text]: ['font-size', 'font-weight', 'text-align', 'line-height', 'letter-spacing', 'text-transform', 'text-decoration-line'],
  [Tile.Size]: ['width', 'height', 'min-width', 'max-width', 'min-height', 'max-height'],
  [Tile.Space]: ['padding-all', 'margin-all'],
  [Tile.Corners]: ['radius', 'border', 'border-style', 'border-color'],
  [Tile.Image]: ['object-fit'],
  [Tile.Link]: [],
  [Tile.Background]: ['fill'],
  [Tile.Effects]: ['opacity', 'shadow', 'blur'],
  [Tile.Layout]: ['display', 'direction', 'align', 'justify', 'gap'],
  [Tile.More]: []
};

export const rowsOf = (tile: Tile, kind: Kind): string[] => (tile === Tile.Text && COLOUR_ROW[kind] !== 'color' ? ['color', ...TILE_ROWS[tile]] : TILE_ROWS[tile]);

export const TILE_LABEL: Record<Tile, string> = {
  [Tile.Colour]: 'text colour',
  [Tile.Text]: 'text',
  [Tile.Size]: 'size',
  [Tile.Space]: 'space',
  [Tile.Corners]: 'border',
  [Tile.Image]: 'image',
  [Tile.Link]: 'link',
  [Tile.Background]: 'background',
  [Tile.Effects]: 'effects',
  [Tile.Layout]: 'layout',
  [Tile.More]: 'more'
};

export const kindOf = (element: Element): Kind => {
  const tag = element.tag.toLowerCase();
  if (HEADINGS.has(tag)) {
    return Kind.Heading;
  }

  return BY_TAG[tag] ?? BY_ROLE[roleOf(element)];
};

export const nameOf = (kind: Kind) => NAMES[kind];

export const tilesOf = (kind: Kind) => TILES[kind];

export const colourRowOf = (kind: Kind) => COLOUR_ROW[kind];

export const detentAfter = (from: Detent.Low | Detent.Tall, dy: number): Detent => {
  if (dy <= -PULL_PX) {
    return Detent.Tall;
  }
  if (dy < PULL_PX) {
    return from;
  }

  return from === Detent.Tall ? Detent.Low : Detent.Closed;
};

type Span = { top: number; bottom: number; visibleTop: number; visibleBottom: number };

export const scrollFor = ({ top, bottom, visibleTop, visibleBottom }: Span) => {
  const limit = visibleBottom - EDGE_PX;
  const start = visibleTop + EDGE_PX;
  if (top < start && bottom > limit) {
    return 0;
  }
  if (top < start) {
    return top - start;
  }
  if (bottom <= limit) {
    return 0;
  }

  return Math.min(bottom - limit, top - start);
};

type Screen = { innerHeight: number; viewHeight: number; offsetTop: number };

export const keyboardInset = ({ innerHeight, viewHeight, offsetTop }: Screen) => Math.max(0, innerHeight - viewHeight - offsetTop);

export const offsetTopOf = (view: VisualViewport) => Math.max(0, view.pageTop - window.scrollY);

export const undoScroll = () => window.scrollY > 0 && window.scrollTo(0, 0);

export function closeKeyboard() {
  const field = document.createElement('input');
  field.style.cssText = 'position:fixed;top:0;opacity:0';
  document.body.append(field);
  field.focus();
  field.blur();
  field.remove();
}

const NO_KEYBOARD_TAGS: ReadonlySet<string> = new Set(['button', 'summary']);

export function writeInSheet(tag: string): boolean {
  const field = NO_KEYBOARD_TAGS.has(tag) ? document.querySelector<HTMLInputElement>('[data-testid="phone-text"]') : null;
  field?.focus();
  field?.select();

  return field !== null;
}

export const SECTION_TITLE: Partial<Record<Section, string>> = {
  [Section.Layout]: 'layout',
  [Section.Size]: 'size',
  [Section.Typography]: 'text shadow',
  [Section.Effects]: 'effects',
  [Section.Position]: 'position',
  [Section.Display]: 'show and scroll',
  [Section.Constraints]: 'proportions',
  [Section.Object]: 'picture place',
  [Section.Grid]: 'grid',
  [Section.Child]: 'inside its row',
  [Section.Stroke]: 'outline and each border',
  [Section.Filters]: 'blend and blur',
  [Section.Transform]: 'move, turn, scale',
  [Section.Transition]: 'smooth changes',
  [Section.TextOptions]: 'text options',
  [Section.List]: 'list marks',
  [Section.Cursor]: 'cursor',
  [Section.Icon]: 'icon'
};

const ELSEWHERE = new Set(['font-family', 'fill-image']);

export type Fold = { section: Section; names: string[] };

export function foldsOf(kind: Kind, role: Role): Fold[] {
  const shown = new Set([colourRowOf(kind), ...tilesOf(kind).flatMap((tile) => rowsOf(tile, kind))]);
  const left = (row: Row) => !row.hidden && !row.group && !shown.has(row.name) && !ELSEWHERE.has(row.name);

  return sectionsOf(role)
    .map((section) => ({ section, names: ROWS.filter((row) => row.section === section && left(row)).map((row) => row.name) }))
    .filter((fold) => fold.names.length > 0);
}

const CLEARABLE = new Set(CSS_ROWS.map((row) => row.name));

export const clearable = (row: Row) => CLEARABLE.has(row.name) && row.control !== Control.Colour;

export const centerFor = ({ top, bottom, visibleTop, visibleBottom }: Span) => {
  const middle = (top + bottom) / 2 - (visibleTop + visibleBottom) / 2;

  return Math.min(middle, top - (visibleTop + EDGE_PX));
};

export const followFor = (grew: number, { bottom, visibleBottom }: Span) => Math.max(0, Math.min(grew, bottom + EDGE_PX - visibleBottom));

export const ROW_LABEL: Record<string, string> = {
  width: 'width',
  height: 'height',
  'min-width': 'min width',
  'max-width': 'max width',
  'min-height': 'min height',
  'max-height': 'max height',
  'padding-all': 'inside',
  'padding-top': 'top',
  'padding-right': 'right',
  'padding-bottom': 'bottom',
  'padding-left': 'left',
  'margin-all': 'outside',
  'margin-top': 'top',
  'margin-right': 'right',
  'margin-bottom': 'bottom',
  'margin-left': 'left',
  'radius-tl': 'top left',
  'radius-tr': 'top right',
  'radius-br': 'bottom right',
  'radius-bl': 'bottom left',
  gap: 'between',
  'font-size': 'size',
  'font-weight': 'weight',
  'text-align': 'align',
  'line-height': 'line height',
  'letter-spacing': 'letter spacing',
  border: 'border width',
  radius: 'corners',
  opacity: 'opacity',
  color: 'text colour',
  fill: 'background',
  'icon-colour': 'icon colour',
  shadow: 'shadow',
  'text-shadow': 'text shadow',
  'text-transform': 'capitals',
  'text-decoration-line': 'line',
  'border-style': 'border style',
  'border-color': 'border colour',
  'object-fit': 'fit',
  display: 'arrange',
  direction: 'direction',
  align: 'align',
  justify: 'spread',
  top: 'top',
  right: 'right',
  bottom: 'bottom',
  left: 'left',
  'z-index': 'layer'
};

export const labelOf = (row: Row) => ROW_LABEL[row.name] ?? row.label.toLowerCase();

export const tileLabelOf = (tile: Tile, kind: Kind): string => {
  if (tile !== Tile.Colour) {
    return TILE_LABEL[tile];
  }

  return labelOf(ROWS.find((row) => row.name === colourRowOf(kind))!);
};

const CHOICE_LABEL: Record<string, Record<string, string>> = {
  'font-weight': { '300': 'light', '400': 'regular', '500': 'medium', '600': 'semibold', '700': 'bold', '800': 'extra bold' },
  'text-align': { 'text-left': 'left', 'text-center': 'center', 'text-right': 'right', 'text-justify': 'justify' },
  direction: { 'flex-row': 'side by side', 'flex-col': 'stacked' },
  align: { 'items-start': 'start', 'items-center': 'center', 'items-end': 'end', 'items-stretch': 'stretch' },
  justify: { 'justify-start': 'start', 'justify-center': 'center', 'justify-end': 'end', 'justify-between': 'apart' }
};

export const choiceLabel = (name: string, choice: string) => CHOICE_LABEL[name]?.[choice] ?? choice.replace(/-/g, ' ');

export const SHADOWS: { label: string; css: string }[] = [
  { label: 'none', css: 'none' },
  { label: 'small', css: '0px 1px 2px 0px rgba(0, 0, 0, 0.05)' },
  { label: 'medium', css: '0px 4px 6px -1px rgba(0, 0, 0, 0.1), 0px 2px 4px -2px rgba(0, 0, 0, 0.1)' },
  { label: 'large', css: '0px 10px 15px -3px rgba(0, 0, 0, 0.1), 0px 4px 6px -4px rgba(0, 0, 0, 0.1)' }
];

const shadowKey = (css: string) => shadowCss(parseShadows(css));

export const sameShadow = (a: string, b: string) => shadowKey(a) === shadowKey(b);

const SLIDER_MAX_PX = 300;
const SLIDER_MAX_SIZE_PX = 1200;
const SIZE_ROW = /width|height/;

export const sliderMax = (name: string, rowMax: number) => Math.min(rowMax, SIZE_ROW.test(name) ? SLIDER_MAX_SIZE_PX : SLIDER_MAX_PX);

export const chosenChoice = (name: string, value: string) => (name === 'text-align' && value === '' ? 'text-left' : value);

const HOME_ROUTE = '/';
const EACH: Record<string, string[]> = {
  'padding-all': ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'],
  'margin-all': ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'],
  radius: ['radius-tl', 'radius-tr', 'radius-br', 'radius-bl']
};

export const pageName = (route: string) => (route === HOME_ROUTE ? 'home' : route.replace(/^\//, '').replace(/-/g, ' ').split('/').join(' / '));

export const splittable = (name: string) => name in EACH;

export const eachOf = (name: string, split: boolean) => (split ? (EACH[name] ?? [name]) : [name]);
