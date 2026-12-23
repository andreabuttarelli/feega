import { Role, roleOf, type Element } from './roles';

export enum Kind {
  Heading = 'heading',
  Text = 'text',
  Button = 'button',
  Link = 'link',
  Image = 'image',
  Icon = 'icon',
  Field = 'field',
  Box = 'box'
}

export enum Tile {
  Colour = 'colour',
  Text = 'text',
  Size = 'size',
  Space = 'space',
  Corners = 'corners',
  Image = 'image',
  Link = 'link'
}

export enum Detent {
  Low = 'low',
  Tall = 'tall',
  Closed = 'closed'
}

export enum Fold {
  Size = 'size',
  Space = 'space',
  Text = 'text',
  Colour = 'colour',
  Background = 'background',
  Border = 'border',
  Effects = 'effects',
  Link = 'link'
}

export const PULL_PX = 60;
export const EDGE_PX = 16;

const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

const BY_TAG: Record<string, Kind> = { button: Kind.Button, a: Kind.Link };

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
  [Kind.Box]: 'section'
};

const TILES: Record<Kind, Tile[]> = {
  [Kind.Heading]: [Tile.Colour, Tile.Text, Tile.Space],
  [Kind.Text]: [Tile.Colour, Tile.Text, Tile.Space],
  [Kind.Button]: [Tile.Colour, Tile.Text, Tile.Size, Tile.Space, Tile.Corners],
  [Kind.Link]: [Tile.Colour, Tile.Text, Tile.Link, Tile.Space],
  [Kind.Image]: [Tile.Image, Tile.Size, Tile.Corners],
  [Kind.Icon]: [Tile.Colour, Tile.Size],
  [Kind.Field]: [Tile.Text, Tile.Size, Tile.Space, Tile.Corners],
  [Kind.Box]: [Tile.Colour, Tile.Size, Tile.Space, Tile.Corners]
};

const COLOUR_ROW: Record<Kind, string> = {
  [Kind.Heading]: 'color',
  [Kind.Text]: 'color',
  [Kind.Link]: 'color',
  [Kind.Field]: 'color',
  [Kind.Button]: 'fill',
  [Kind.Box]: 'fill',
  [Kind.Image]: 'fill',
  [Kind.Icon]: 'icon-colour'
};

export const TILE_ROWS: Record<Tile, string[]> = {
  [Tile.Colour]: [],
  [Tile.Text]: ['font-size', 'font-weight', 'text-align'],
  [Tile.Size]: ['width', 'height'],
  [Tile.Space]: ['padding-all', 'gap'],
  [Tile.Corners]: ['radius'],
  [Tile.Image]: [],
  [Tile.Link]: []
};

export const TILE_LABEL: Record<Tile, string> = {
  [Tile.Colour]: 'colour',
  [Tile.Text]: 'text',
  [Tile.Size]: 'size',
  [Tile.Space]: 'space',
  [Tile.Corners]: 'corners',
  [Tile.Image]: 'image',
  [Tile.Link]: 'link'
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

const BOX_FOLDS = [Fold.Size, Fold.Space, Fold.Background, Fold.Border, Fold.Effects];

const FOLDS: Record<Kind, Fold[]> = {
  [Kind.Heading]: [Fold.Size, Fold.Space, Fold.Text, Fold.Colour, Fold.Effects],
  [Kind.Text]: [Fold.Size, Fold.Space, Fold.Text, Fold.Colour, Fold.Effects],
  [Kind.Button]: [Fold.Size, Fold.Space, Fold.Text, Fold.Background, Fold.Border, Fold.Effects],
  [Kind.Link]: [Fold.Size, Fold.Space, Fold.Text, Fold.Colour, Fold.Link, Fold.Effects],
  [Kind.Image]: [Fold.Size, Fold.Border, Fold.Effects],
  [Kind.Icon]: [Fold.Size, Fold.Colour, Fold.Effects],
  [Kind.Field]: [Fold.Size, Fold.Space, Fold.Text, Fold.Background, Fold.Border, Fold.Effects],
  [Kind.Box]: BOX_FOLDS
};

export const FOLD_ROWS: Record<Fold, string[]> = {
  [Fold.Size]: ['width', 'height'],
  [Fold.Space]: ['padding-all', 'margin-all', 'gap'],
  [Fold.Text]: ['font-size', 'font-weight', 'text-align', 'line-height', 'letter-spacing'],
  [Fold.Colour]: [],
  [Fold.Background]: [],
  [Fold.Border]: ['border', 'radius'],
  [Fold.Effects]: ['opacity'],
  [Fold.Link]: []
};

export const LIMIT_ROWS = ['min-width', 'max-width', 'min-height', 'max-height'];

export const foldsOf = (kind: Kind) => FOLDS[kind];

export const centerFor = ({ top, bottom, visibleTop, visibleBottom }: Span) => {
  const middle = (top + bottom) / 2 - (visibleTop + visibleBottom) / 2;

  return Math.min(middle, top - (visibleTop + EDGE_PX));
};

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
  fill: 'colour',
  'icon-colour': 'colour'
};

export const CHOICE_LABEL: Record<string, Record<string, string>> = {
  'font-weight': { '300': 'light', '400': 'regular', '500': 'medium', '600': 'semibold', '700': 'bold', '800': 'extra bold' },
  'text-align': { 'text-left': 'left', 'text-center': 'center', 'text-right': 'right' }
};

const SLIDER_MAX_PX = 300;
const SLIDER_MAX_SIZE_PX = 1200;
const SIZE_ROW = /width|height/;

export const sliderMax = (name: string, rowMax: number) => Math.min(rowMax, SIZE_ROW.test(name) ? SLIDER_MAX_SIZE_PX : SLIDER_MAX_PX);

export const chosenChoice = (name: string, value: string) => (name === 'text-align' && value === '' ? 'text-left' : value);

const HOME_ROUTE = '/';
const SIDE_ROWS = ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'];

export const pageName = (route: string) => (route === HOME_ROUTE ? 'home' : route.replace(/^\//, '').replace(/-/g, ' ').split('/').join(' / '));

export const sideRows = (names: string[], each: boolean) => (each ? names.flatMap((name) => (name === 'padding-all' ? SIDE_ROWS : [name])) : names);
