import { fontFamilyOf, idOf, numberOf } from '@feega/live-edit/known-values';
import { GradientKind, NodeKind, type Decl, type DesignNode, type SvgGradient } from '../design-paste/design-node';

import { pathData } from './penpot-path';

export enum Naming {
  Scoped = 'scoped',
  Plain = 'plain'
}

export enum Shapes {
  Boards = 'boards',
  Any = 'any'
}

export type PenpotScene = { nodes: DesignNode[]; leftOut: number; sheetId: string };

type Json = Record<string, unknown>;
type Origin = { x: number; y: number };

enum Layout {
  Root = 'root',
  Free = 'free',
  Flex = 'flex',
  Grid = 'grid'
}

enum Shape {
  Box = 'box',
  Text = 'text',
  Path = 'path',
  Skipped = 'skipped'
}

const CONTAINERS = new Set(['frame', 'group', 'path', 'bool']);

const SHAPES: Record<string, Shape> = {
  frame: Shape.Box,
  group: Shape.Box,
  rect: Shape.Box,
  circle: Shape.Box,
  text: Shape.Text,
  path: Shape.Path,
  bool: Shape.Path,
  image: Shape.Skipped,
  'svg-raw': Shape.Skipped
};

const BOARD = 'frame';
const CIRCLE = 'circle';
const DIGITS = 100;
const BYTE = 255;
const HEX_PAIRS = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i;
const HEX_BASE = 16;
const OPAQUE = 1;
const REGULAR_WEIGHT = 400;
const WEIGHT_STEP = 100;
const LIGHTEST_WEIGHT = 100;
const HEAVIEST_WEIGHT = 900;
const SCOPE_LENGTH = 6;
const UNNAMED = 'layer';
const FONT_FALLBACK = 'sans-serif';
const FULL_TURN = 360;
const HALF_TURN = 180;

const LAYOUTS: Record<string, Layout> = { flex: Layout.Flex, grid: Layout.Grid };
const DIRECTIONS: Record<string, string> = { column: 'column', 'row-reverse': 'row-reverse', 'column-reverse': 'column-reverse' };
const COLUMN_DIRECTIONS = new Set(['column', 'column-reverse']);
const JUSTIFY: Record<string, string> = { center: 'center', end: 'flex-end', 'space-between': 'space-between', 'space-around': 'space-around', 'space-evenly': 'space-evenly' };
const ALIGN: Record<string, string> = { center: 'center', end: 'flex-end', stretch: 'stretch' };
const TEXT_ALIGN: Record<string, string> = { center: 'center', right: 'right', justify: 'justify' };
const DECORATION: Record<string, string> = { underline: 'underline', 'line-through': 'line-through' };
const SHADOWS: Record<string, string> = { 'drop-shadow': '', 'inner-shadow': 'inset ' };
const TEXT_TRANSFORM = new Set(['uppercase', 'lowercase', 'capitalize']);
const STROKE_OFFSET: Record<string, (width: number) => number> = { inner: (width) => -width, center: (width) => -width / 2, outer: () => 0 };
const DEFAULT_ALIGN = 'inner';
const STROKE_STYLES: Record<string, string> = { dashed: 'dashed', dotted: 'dotted', mixed: 'dashed' };
const DASH_PATTERNS: Record<string, (width: number) => string> = { dashed: (width) => `${width * 4} ${width * 2}`, dotted: (width) => `${width} ${width * 2}` };
const HUGS = 'auto';
const FILLS = 'fill';
const WIDTH_HUGS = new Set(['auto-width']);
const HEIGHT_HUGS = new Set(['auto-width', 'auto-height']);

const TRACKS: Record<string, (value: number) => string> = {
  flex: (value) => `${round(value || 1)}fr`,
  fixed: (value) => `${round(value)}px`,
  percent: (value) => `${round(value)}%`,
  auto: () => 'auto'
};

const FLOWING = new Set([Layout.Flex, Layout.Grid]);
const MIN_PAINTED_SIDE = 1;
const SPACE_EM = 0.25;
const BOX = ['x', 'y', 'width', 'height'];

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const objectOf = (value: unknown): Json => (isObject(value) ? value : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const round = (n: number) => Math.round(n * DIGITS) / DIGITS;
const px = (n: number) => `${round(n)}px`;

function colourOf(hex: unknown, opacity: unknown): string | null {
  const pairs = HEX_PAIRS.exec(textOf(hex));
  if (!pairs) {
    return null;
  }

  const alpha = round(opacity === undefined ? OPAQUE : numberOf(opacity));
  const [red, green, blue] = pairs.slice(1).map((pair) => parseInt(pair, HEX_BASE));
  return alpha < OPAQUE ? `rgba(${red}, ${green}, ${blue}, ${alpha})` : `#${pairs.slice(1).join('').toLowerCase()}`;
}

const solidOf = (fills: unknown): string | null =>
  listOf(fills)
    .map(objectOf)
    .filter((fill) => !fill.hidden && fill.fillColor)
    .map((fill) => colourOf(fill.fillColor, fill.fillOpacity))
    .find(Boolean) ?? null;

const gradientFillOf = (fills: unknown): Json | null => listOf(fills).map(objectOf).find((fill) => !fill.hidden && isObject(fill.fillColorGradient))?.fillColorGradient as Json | undefined ?? null;

function stopsOf(gradient: Json): { offset: number; colour: string }[] {
  return listOf(gradient.stops).map(objectOf).map((stop) => ({ offset: round(numberOf(stop.offset)), colour: colourOf(stop.color, stop.opacity) ?? 'transparent' }));
}

function cssGradientOf(gradient: Json, width: number, height: number): string {
  const stops = stopsOf(gradient).map(({ offset, colour }) => `${colour} ${round(offset * 100)}%`).join(', ');
  if (gradient.type === 'radial') {
    return `radial-gradient(${stops})`;
  }

  const dx = (numberOf(gradient.endX) - numberOf(gradient.startX)) * width;
  const dy = (numberOf(gradient.endY) - numberOf(gradient.startY)) * height;
  const angle = (Math.round((Math.atan2(dx, -dy) * HALF_TURN) / Math.PI) + FULL_TURN) % FULL_TURN;
  return `linear-gradient(${angle}deg, ${stops})`;
}

function svgGradientOf(gradient: Json, width: number, height: number): SvgGradient {
  const stops = listOf(gradient.stops).map(objectOf).map((stop) => ({ offset: round(numberOf(stop.offset)), colour: colourOf(stop.color, OPAQUE) ?? '#000000', opacity: round(stop.opacity === undefined ? OPAQUE : numberOf(stop.opacity)) }));
  const [x1, y1, x2, y2] = [numberOf(gradient.startX) * width, numberOf(gradient.startY) * height, numberOf(gradient.endX) * width, numberOf(gradient.endY) * height].map((n) => String(round(n)));
  if (gradient.type === 'radial') {
    const radius = String(round(Math.hypot(Number(x2) - Number(x1), Number(y2) - Number(y1))));
    return { kind: GradientKind.Radial, attributes: [['gradientUnits', 'userSpaceOnUse'], ['cx', x1], ['cy', y1], ['r', radius]], stops };
  }

  return { kind: GradientKind.Linear, attributes: [['gradientUnits', 'userSpaceOnUse'], ['x1', x1], ['y1', y1], ['x2', x2], ['y2', y2]], stops };
}

function radiusOf(shape: Json): string | null {
  if (shape.type === CIRCLE) {
    return '50%';
  }

  const corners = ['r1', 'r2', 'r3', 'r4'].map((corner) => numberOf(shape[corner]));
  if (!corners.some(Boolean)) {
    return null;
  }

  return corners.every((corner) => corner === corners[0]) ? px(corners[0]) : corners.map(px).join(' ');
}

function shadowOf(shape: Json): string | null {
  const shadows = listOf(shape.shadow).map(objectOf).filter((shadow) => !shadow.hidden && textOf(shadow.style) in SHADOWS);
  if (!shadows.length) {
    return null;
  }

  return shadows
    .map((shadow) => {
      const colour = objectOf(shadow.color);
      return `${SHADOWS[textOf(shadow.style)]}${px(numberOf(shadow.offsetX))} ${px(numberOf(shadow.offsetY))} ${px(numberOf(shadow.blur))} ${px(numberOf(shadow.spread))} ${colourOf(colour.color, colour.opacity)}`;
    })
    .join(', ');
}

type Stroke = { colour: string; width: number; offset: number; round: boolean; style: string; align: string };

function strokesOf(shape: Json): Stroke[] {
  return listOf(shape.strokes)
    .map(objectOf)
    .flatMap((stroke) => {
      const colour = !stroke.hidden && numberOf(stroke.strokeWidth) > 0 ? colourOf(stroke.strokeColor, stroke.strokeOpacity) : null;
      if (!colour) {
        return [];
      }
      const width = numberOf(stroke.strokeWidth);
      const align = textOf(stroke.strokeAlignment) in STROKE_OFFSET ? textOf(stroke.strokeAlignment) : DEFAULT_ALIGN;

      return [{ colour, width, align, round: stroke.strokeCapStart === 'round' || stroke.strokeCapEnd === 'round', offset: STROKE_OFFSET[align]!(width), style: STROKE_STYLES[textOf(stroke.strokeStyle)] ?? 'solid' }];
    });
}

const strokeOf = (shape: Json): Stroke | null => strokesOf(shape)[0] ?? null;

const RING_SHARES: Record<string, { inside: boolean; share: number }[]> = {
  inner: [{ inside: true, share: 1 }],
  outer: [{ inside: false, share: 1 }],
  center: [{ inside: true, share: 0.5 }, { inside: false, share: 0.5 }]
};

const ringsOf = ({ colour, width, align }: Stroke): string[] => RING_SHARES[align]!.map(({ inside, share }) => `${inside ? 'inset ' : ''}0 0 0 ${px(width * share)} ${colour}`);

function strokeDecls(shape: Json): Decl[] {
  const [first, ...rest] = strokesOf(shape);
  if (!first) {
    return [];
  }
  const decls: Decl[] = [['outline', `${px(first.width)} ${first.style} ${first.colour}`], ['outline-offset', px(first.offset)]];

  return rest.length ? [...decls, ['box-shadow', rest.flatMap(ringsOf).join(', ')]] : decls;
}

function textStrokeOf(shape: Json): Decl[] {
  const stroke = strokeOf(shape);

  return stroke ? [['-webkit-text-stroke', `${px(stroke.width)} ${stroke.colour}`]] : [];
}

function placementOf(shape: Json, layout: Layout, origin: Origin): Decl[] {
  const free = layout === Layout.Free || (layout !== Layout.Root && shape.layoutItemAbsolute === true);
  const rotation = round(numberOf(shape.rotation));
  const turn: Decl[] = rotation ? [['transform', `rotate(${rotation}deg)`]] : [];
  if (free) {
    return [['position', 'absolute'], ['left', px(numberOf(shape.x) - origin.x)], ['top', px(numberOf(shape.y) - origin.y)], ...turn];
  }

  return turn;
}

function gapsOf(shape: Json): Decl[] {
  const gap = objectOf(shape.layoutGap);
  const [rowGap, columnGap] = [numberOf(gap.rowGap), numberOf(gap.columnGap)];
  if (rowGap === columnGap) {
    return rowGap ? [['gap', px(rowGap)]] : [];
  }

  return [...(rowGap ? [['row-gap', px(rowGap)] as Decl] : []), ...(columnGap ? [['column-gap', px(columnGap)] as Decl] : [])];
}

function paddingOf(shape: Json): Decl[] {
  const padding = objectOf(shape.layoutPadding);
  const sides = ['p1', 'p2', 'p3', 'p4'].map((side) => numberOf(padding[side]));
  return sides.some(Boolean) ? [['padding', sides.map(px).join(' ')]] : [];
}

function flexOf(shape: Json): Decl[] {
  const decls: Decl[] = [['display', 'flex']];
  const direction = DIRECTIONS[textOf(shape.layoutFlexDir)];
  if (direction) {
    decls.push(['flex-direction', direction]);
  }
  if (shape.layoutWrapType === 'wrap') {
    decls.push(['flex-wrap', 'wrap']);
  }
  decls.push(...gapsOf(shape), ...paddingOf(shape));
  const justify = JUSTIFY[textOf(shape.layoutJustifyContent)];
  if (justify) {
    decls.push(['justify-content', justify]);
  }
  const align = ALIGN[textOf(shape.layoutAlignItems)];
  if (align) {
    decls.push(['align-items', align]);
  }
  return decls;
}

const tracksOf = (tracks: unknown) =>
  listOf(tracks)
    .map(objectOf)
    .map((track) => (TRACKS[textOf(track.type)] ?? TRACKS.auto)(numberOf(track.value)))
    .join(' ');

function gridOf(shape: Json): Decl[] {
  const decls: Decl[] = [['display', 'grid']];
  const columns = tracksOf(shape.layoutGridColumns);
  if (columns) {
    decls.push(['grid-template-columns', columns]);
  }
  const rows = tracksOf(shape.layoutGridRows);
  if (rows) {
    decls.push(['grid-template-rows', rows]);
  }
  return [...decls, ...gapsOf(shape), ...paddingOf(shape)];
}

const INNER: Record<Layout, (shape: Json) => Decl[]> = { [Layout.Flex]: flexOf, [Layout.Grid]: gridOf, [Layout.Free]: () => [], [Layout.Root]: () => [] };

function sizeOf(shape: Json, layout: Layout, parent: Json): Decl[] {
  const text = shape.type === 'text';
  const growType = textOf(shape.growType);
  const widthHugs = text ? WIDTH_HUGS.has(growType) : shape.layoutItemHSizing === HUGS && Boolean(LAYOUTS[textOf(shape.layout)]);
  const heightHugs = text ? HEIGHT_HUGS.has(growType) : shape.layoutItemVSizing === HUGS && Boolean(LAYOUTS[textOf(shape.layout)]);
  const column = COLUMN_DIRECTIONS.has(textOf(parent.layoutFlexDir));
  const widthFills = layout === Layout.Flex && shape.layoutItemHSizing === FILLS;
  const heightFills = layout === Layout.Flex && shape.layoutItemVSizing === FILLS;
  const decls: Decl[] = [];
  if (widthFills) {
    decls.push(column ? ['align-self', 'stretch'] : ['flex-grow', '1']);
  }
  if (heightFills) {
    decls.push(column ? ['flex-grow', '1'] : ['align-self', 'stretch']);
  }
  if (!widthHugs && !widthFills) {
    decls.push(['width', px(numberOf(shape.width))]);
  }
  if (!widthHugs && !widthFills && layout === Layout.Root) {
    decls.push(['max-width', '100%']);
  }
  if (!heightHugs && !heightFills) {
    decls.push(['height', px(numberOf(shape.height))]);
  }
  return decls;
}

function lookOf(shape: Json, clips: boolean): Decl[] {
  const decls: Decl[] = [];
  const fill = solidOf(shape.fills);
  if (fill) {
    decls.push(['background-color', fill]);
  }
  const gradient = gradientFillOf(shape.fills);
  if (gradient) {
    decls.push(['background-image', cssGradientOf(gradient, numberOf(shape.width), numberOf(shape.height))]);
  }
  const radius = radiusOf(shape);
  if (radius) {
    decls.push(['border-radius', radius]);
  }
  const shadow = shadowOf(shape);
  const rings = strokeDecls(shape);
  const ringShadow = rings.find(([property]) => property === 'box-shadow')?.[1];
  decls.push(...rings.filter(([property]) => property !== 'box-shadow'));
  const shadows = [ringShadow, shadow].filter(Boolean).join(', ');
  if (shadows) {
    decls.push(['box-shadow', shadows]);
  }
  if (clips) {
    decls.push(['overflow', 'hidden']);
  }
  return decls;
}

const opacityOf = (shape: Json): Decl[] => (shape.opacity !== undefined && numberOf(shape.opacity) < OPAQUE ? [['opacity', String(round(numberOf(shape.opacity)))]] : []);

function leavesOf(node: unknown): Json[] {
  const children = listOf(objectOf(node).children);
  return children.length ? children.flatMap(leavesOf) : [objectOf(node)];
}

const paragraphsOf = (content: unknown): Json[] => listOf(objectOf(content).children).flatMap((set) => listOf(objectOf(set).children).map(objectOf));

function weightOf(value: unknown): number {
  const step = Math.round(numberOf(value) / WEIGHT_STEP) * WEIGHT_STEP;

  return step > 0 ? Math.min(HEAVIEST_WEIGHT, Math.max(LIGHTEST_WEIGHT, step)) : REGULAR_WEIGHT;
}

const textLeavesOf = (shape: Json): Json[] => leavesOf(shape.content).filter((leaf) => typeof leaf.text === 'string');

function typeOf(shape: Json, run?: Json): Decl[] {
  const paragraph = paragraphsOf(shape.content)[0] ?? {};
  const first = run ?? textLeavesOf(shape)[0] ?? {};
  const decls: Decl[] = !run && WIDTH_HUGS.has(textOf(shape.growType)) ? [['white-space', 'nowrap']] : [];
  const colour = solidOf(first.fills);
  if (colour) {
    decls.push(['color', colour]);
  }
  const family = fontFamilyOf(first.fontFamily);
  if (family) {
    decls.push(['font-family', `"${family}", ${FONT_FALLBACK}`]);
  }
  if (first.fontSize) {
    decls.push(['font-size', px(numberOf(first.fontSize))]);
  }
  const weight = weightOf(first.fontWeight);
  if (weight !== REGULAR_WEIGHT) {
    decls.push(['font-weight', String(weight)]);
  }
  if (first.fontStyle === 'italic') {
    decls.push(['font-style', 'italic']);
  }
  if (numberOf(first.lineHeight) > 0) {
    decls.push(['line-height', String(round(numberOf(first.lineHeight)))]);
  }
  if (numberOf(first.letterSpacing)) {
    decls.push(['letter-spacing', px(numberOf(first.letterSpacing))]);
  }
  const align = TEXT_ALIGN[textOf(paragraph.textAlign)];
  if (align) {
    decls.push(['text-align', align]);
  }
  const transform = TEXT_TRANSFORM.has(textOf(first.textTransform)) ? textOf(first.textTransform) : '';
  if (transform) {
    decls.push(['text-transform', transform]);
  }
  const decoration = DECORATION[textOf(first.textDecoration)];
  if (decoration) {
    decls.push(['text-decoration', decoration]);
  }
  return decls;
}

const textBodyOf = (shape: Json): string => paragraphsOf(shape.content).map((paragraph) => leavesOf(paragraph).map((leaf) => textOf(leaf.text)).join('')).join('\n');

const pathOf = (shape: Json): string => pathData(shape.content, { x: numberOf(shape.x), y: numberOf(shape.y) });

type Walk = { objects: Json; leftOut: number; scope: string };

const nameOf = (shape: Json, walk: Walk): string => `${textOf(shape.name) || UNNAMED} ${walk.scope}`.trim();

function landedBox(shape: Json): Json {
  const corners = listOf(shape.points).map(objectOf);
  if (!numberOf(shape.rotation) || !CONTAINERS.has(textOf(shape.type)) || corners.length === 0) {
    return shape;
  }

  const [xs, ys] = [corners.map((corner) => numberOf(corner.x)), corners.map((corner) => numberOf(corner.y))];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];

  return { ...shape, x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y, rotation: 0 };
}

function boxed(shape: Json): Json {
  const bounds = objectOf(shape.selrect);

  return landedBox({ ...shape, ...Object.fromEntries(BOX.map((side) => [side, shape[side] ?? bounds[side]])) });
}

function vectorOf(shape: Json, layout: Layout, origin: Origin, walk: Walk): DesignNode | null {
  const path = pathOf(shape);
  if (!path) {
    return null;
  }

  const [width, height] = [numberOf(shape.width), numberOf(shape.height)].map((side) => Math.max(side, MIN_PAINTED_SIDE));
  const gradient = gradientFillOf(shape.fills);
  const stroke = strokeOf(shape);
  const decls: Decl[] = [...placementOf(shape, layout, origin), ['width', px(width)], ['height', px(height)], ['overflow', 'visible'], ...opacityOf(shape)];
  const fill = gradient ? svgGradientOf(gradient, width, height) : (solidOf(shape.fills) ?? 'none');
  return { kind: NodeKind.Vector, name: nameOf(shape, walk), decls, art: { width, height, path, fill, evenOdd: false, stroke: stroke ? { colour: stroke.colour, width: stroke.width, round: stroke.round, dash: DASH_PATTERNS[stroke.style]?.(stroke.width) } : undefined } };
}

function nodeOf(id: string, layout: Layout, parent: Json, walk: Walk): DesignNode[] {
  const shape = boxed(objectOf(walk.objects[id]));
  const kind = SHAPES[textOf(shape.type)];
  const origin = { x: numberOf(parent.x), y: numberOf(parent.y) };
  if (shape.hidden === true || !kind) {
    return [];
  }
  if (kind === Shape.Skipped) {
    walk.leftOut += 1;
    return [];
  }
  if (kind === Shape.Path) {
    const vector = vectorOf(shape, layout, origin, walk);
    return vector ? [vector] : [];
  }
  if (kind === Shape.Text) {
    const decls: Decl[] = [...placementOf(shape, layout, origin), ['margin', '0'], ...sizeOf(shape, layout, parent), ...typeOf(shape), ...textStrokeOf(shape), ...opacityOf(shape)];
    const runs = textLeavesOf(shape);
    const styles = new Set(runs.map((run) => JSON.stringify(typeOf(shape, run))));
    if (paragraphsOf(shape.content).length > 1 || styles.size < 2) {
      return [{ kind: NodeKind.Text, name: nameOf(shape, walk), decls, text: textBodyOf(shape) }];
    }

    const lineDecls: Decl[] = [...placementOf(shape, layout, origin), ['display', 'flex'], ['align-items', 'baseline'], ['margin', '0'], ...sizeOf(shape, layout, parent), ...opacityOf(shape)];
    const parts = runs.map((run, at): DesignNode => {
      const text = textOf(run.text);
      const [before, after] = [text.length - text.trimStart().length, text.length - text.trimEnd().length].map((spaces) => spaces * SPACE_EM * numberOf(run.fontSize));
      const gaps: Decl[] = [...(before ? [['padding-left', px(before)] as Decl] : []), ...(after ? [['padding-right', px(after)] as Decl] : [])];

      return { kind: NodeKind.Text, name: `${nameOf(shape, walk)} run ${at + 1}`.trim(), decls: [['margin', '0'], ['white-space', 'pre'], ...gaps, ...typeOf(shape, run)], text: text.trim() };
    });

    return [{ kind: NodeKind.Box, name: nameOf(shape, walk), decls: lineDecls, children: parts }];
  }

  const own = LAYOUTS[textOf(shape.layout)] ?? Layout.Free;
  const layers = listOf(shape.shapes).map(textOf);
  const kids = FLOWING.has(own) ? layers.reverse() : layers;
  const children = kids.flatMap((kid) => nodeOf(kid, own, shape, walk));
  const positioned = own === Layout.Free && children.length && layout !== Layout.Free ? [['position', 'relative'] as Decl] : [];
  const clips = shape.type === BOARD && shape.showContent !== true && children.length > 0;
  const decls: Decl[] = [...placementOf(shape, layout, origin), ...INNER[own](shape), ...positioned, ...sizeOf(shape, layout, parent), ...lookOf(shape, clips), ...opacityOf(shape)];
  return [{ kind: NodeKind.Box, name: nameOf(shape, walk), decls, children }];
}

function objectsWith(file: unknown, boardId: string, pageId: string | undefined, shapes: Shapes): Json | null {
  const data = objectOf(objectOf(file).data);
  const index = objectOf(data.pagesIndex);
  const page = listOf(data.pages)
    .filter((id) => pageId === undefined || id === pageId)
    .map((id) => objectOf(objectOf(index[textOf(id)]).objects))
    .find((objects) => (shapes === Shapes.Any ? boardId in objects : objectOf(objects[boardId]).type === BOARD));

  return page ?? null;
}

export function penpotScene(file: unknown, boardId: string, naming: Naming = Naming.Scoped, pageId?: string, shapes: Shapes = Shapes.Boards): PenpotScene | null {
  const objects = objectsWith(file, boardId, pageId, shapes);
  if (!objects) {
    return null;
  }

  const sheetId = idOf(boardId);
  const walk: Walk = { objects, leftOut: 0, scope: naming === Naming.Scoped ? sheetId.slice(-SCOPE_LENGTH) : '' };
  const board = nodeOf(boardId, Layout.Root, {}, walk);
  const visible = board.some((node) => node.kind !== NodeKind.Box || node.children.length > 0);
  return { nodes: visible || shapes === Shapes.Any ? board : [], leftOut: walk.leftOut, sheetId };
}
