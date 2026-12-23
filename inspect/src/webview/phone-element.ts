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

export enum Opens {
  Control = 'control',
  More = 'more'
}

export enum Detent {
  Low = 'low',
  Tall = 'tall',
  Closed = 'closed'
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
  [Kind.Heading]: 'Heading',
  [Kind.Text]: 'Text',
  [Kind.Button]: 'Button',
  [Kind.Link]: 'Link',
  [Kind.Image]: 'Image',
  [Kind.Icon]: 'Icon',
  [Kind.Field]: 'Field',
  [Kind.Box]: 'Section'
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

const OPENS: Record<Tile, Opens> = {
  [Tile.Colour]: Opens.Control,
  [Tile.Text]: Opens.Control,
  [Tile.Size]: Opens.Control,
  [Tile.Space]: Opens.Control,
  [Tile.Corners]: Opens.Control,
  [Tile.Image]: Opens.More,
  [Tile.Link]: Opens.More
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

export const opensOf = (tile: Tile) => OPENS[tile];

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
