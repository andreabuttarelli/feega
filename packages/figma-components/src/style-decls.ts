import type { FigmaFile, FigmaNode, FigmaPaint, VariableNames } from './figma-file';
import { imagePaints, imageRefOf, type ImageUrls } from './images';
import { colour, plain, px, solid } from './paint-css';
import { fontFamily } from './safe';
import { strokeOutline, strokeShadows, strokeText } from './stroke-decls';
import type { Decl, Value } from './tree';

export enum Layout {
  Row = 'HORIZONTAL',
  Column = 'VERTICAL',
  Grid = 'GRID'
}

export type Frame = { layout: Layout | null; box?: { x: number; y: number } };

export type StyleSources = { file: FigmaFile; variables: VariableNames; images: ImageUrls };

const SPACE_BETWEEN = 'SPACE_BETWEEN';

const ALIGN: Record<string, string> = { MIN: 'flex-start', CENTER: 'center', MAX: 'flex-end', SPACE_BETWEEN: 'space-between', BASELINE: 'baseline' };
const TEXT_ALIGN: Record<string, string> = { LEFT: 'left', CENTER: 'center', RIGHT: 'right', JUSTIFIED: 'justify' };
const TEXT_CASE: Record<string, string> = { UPPER: 'uppercase', LOWER: 'lowercase', TITLE: 'capitalize' };

const TEXT_SIZE = new Set(['flex', 'align-self', 'width']);

function paintValue(paint: FigmaPaint, node: FigmaNode, styleKey: string, sources: StyleSources): Value {
  const literal = colour(paint.color!, paint.opacity);
  const variable = paint.boundVariables?.color?.id;
  const styleId = node.styles?.[styleKey];
  const ref = (variable && sources.variables[variable]) || (styleId && sources.file.styles?.[styleId]?.name) || undefined;

  return ref ? { literal, ref } : { literal };
}

function padding({ paddingTop = 0, paddingRight = 0, paddingBottom = 0, paddingLeft = 0 }: FigmaNode): string | null {
  if (!paddingTop && !paddingRight && !paddingBottom && !paddingLeft) {
    return null;
  }
  if (paddingTop === paddingBottom && paddingLeft === paddingRight) {
    return paddingTop === paddingLeft ? px(paddingTop) : `${px(paddingTop)} ${px(paddingLeft)}`;
  }

  return [paddingTop, paddingRight, paddingBottom, paddingLeft].map(px).join(' ');
}

function gapDecls(node: FigmaNode): Decl[] {
  const wrapped = node.layoutWrap === 'WRAP';
  const main = node.primaryAxisAlignItems === SPACE_BETWEEN ? 0 : (node.itemSpacing ?? 0);
  const cross = wrapped ? (node.counterAxisSpacing ?? main) : main;
  const spacing: Decl[] = main === cross ? (main ? [['gap', plain(px(main))]] : []) : [['gap', plain(`${px(cross)} ${px(main)}`)]];

  return wrapped ? [['flex-wrap', plain('wrap')], ...spacing] : spacing;
}

function gridDecls(node: FigmaNode): Decl[] {
  const columns = Math.max(1, node.gridColumnCount ?? 1);
  const row = node.gridRowGap ?? 0;
  const column = node.gridColumnGap ?? 0;
  const gap: Decl[] = row || column ? [['gap', plain(row === column ? px(row) : `${px(row)} ${px(column)}`)]] : [];

  return [['display', plain('grid')], ['grid-template-columns', plain(`repeat(${columns}, minmax(0, 1fr))`)], ...gap];
}

function layoutDecls(node: FigmaNode, parent: Frame): Decl[] {
  const decls: Decl[] = [];
  const mode = node.layoutMode === Layout.Row || node.layoutMode === Layout.Column || node.layoutMode === Layout.Grid ? node.layoutMode : null;
  if (mode === Layout.Grid) {
    decls.push(...gridDecls(node));
  }
  if (mode && mode !== Layout.Grid) {
    decls.push(['display', plain('flex')], ['flex-direction', plain(mode === Layout.Row ? 'row' : 'column')]);
    decls.push(...gapDecls(node));
    decls.push(['justify-content', plain(ALIGN[node.primaryAxisAlignItems ?? 'MIN'] ?? 'flex-start')], ['align-items', plain(ALIGN[node.counterAxisAlignItems ?? 'MIN'] ?? 'flex-start')]);
  }
  const inner = mode ? padding(node) : null;
  if (inner) {
    decls.push(['padding', plain(inner)]);
  }
  if (!mode) {
    if (node.children?.length) {
      decls.push(['position', plain('relative')]);
    }
    const own = ownSize(node);
    if (own) {
      decls.push(['width', plain(px(own.width))], ['height', plain(px(own.height))]);
    }
  }

  return [...decls, ...sizeDecls(node, parent)];
}

function sizeDecls(node: FigmaNode, parent: Frame): Decl[] {
  const box = ownSize(node);
  const decls: Decl[] = [];
  const horizontal = node.layoutSizingHorizontal;
  const vertical = node.layoutSizingVertical;
  if (parent.layout && parent.layout !== Layout.Grid && (horizontal === 'FILL' || vertical === 'FILL')) {
    const mainFilled = parent.layout === Layout.Row ? horizontal === 'FILL' : vertical === 'FILL';
    decls.push(mainFilled ? ['flex', plain('1 1 0')] : ['align-self', plain('stretch')]);
  }
  if (box && horizontal === 'FIXED') {
    decls.push(['width', plain(px(box.width))]);
  }
  if (box && vertical === 'FIXED') {
    decls.push(['height', plain(px(box.height))]);
  }

  return decls;
}

const TURN_EPSILON = 0.001;
const TURN_DIGITS = 10000;

function turnOf(node: FigmaNode): number[] | null {
  const [[a = 1, c = 0] = [], [b = 0, d = 1] = []] = node.relativeTransform ?? [];
  const straight = Math.abs(a - 1) < TURN_EPSILON && Math.abs(b) < TURN_EPSILON && Math.abs(c) < TURN_EPSILON && Math.abs(d - 1) < TURN_EPSILON;

  return straight || !node.size ? null : [a, b, c, d].map((value) => Math.round(value * TURN_DIGITS) / TURN_DIGITS);
}

export function ownSize(node: FigmaNode): { width: number; height: number } | null {
  const box = node.absoluteBoundingBox;
  if (turnOf(node)) {
    return { width: node.size!.x, height: node.size!.y };
  }

  return box ? { width: box.width, height: box.height } : null;
}

export function absoluteDecls(node: FigmaNode, parent: Frame): Decl[] {
  const box = node.absoluteBoundingBox;
  if (parent.layout || !parent.box || !box) {
    return [];
  }
  const turn = turnOf(node);
  const own = ownSize(node)!;
  const left = turn ? box.x + box.width / 2 - own.width / 2 : box.x;
  const top = turn ? box.y + box.height / 2 - own.height / 2 : box.y;
  const placed: Decl[] = [['position', plain('absolute')], ['left', plain(px(left - parent.box.x))], ['top', plain(px(top - parent.box.y))]];

  return turn ? [...placed, ['transform', plain(`matrix(${turn.join(', ')}, 0, 0)`)], ['transform-origin', plain('center')]] : placed;
}

const GRADIENT_PAINT = /^GRADIENT_(LINEAR|RADIAL)$/;
const DEGREES = 180 / Math.PI;
const PERCENT = 100;

function gradient(paints: FigmaPaint[] | undefined): string | null {
  const paint = paints?.find((candidate) => GRADIENT_PAINT.test(candidate.type) && candidate.visible !== false && candidate.gradientStops?.length);
  if (!paint) {
    return null;
  }
  const stops = paint.gradientStops!.map(({ position, color }) => `${colour(color, paint.opacity)} ${Math.round(position * PERCENT * 100) / 100}%`).join(', ');
  const [from, to] = paint.gradientHandlePositions ?? [];
  if (paint.type === 'GRADIENT_RADIAL') {
    return `radial-gradient(circle, ${stops})`;
  }
  const angle = from && to ? Math.round(Math.atan2(to.x - from.x, from.y - to.y) * DEGREES) : 180;

  return `linear-gradient(${(angle + 360) % 360}deg, ${stops})`;
}

function backgroundLayers(node: FigmaNode, images: ImageUrls): string[] {
  const ramp = gradient(node.fills);
  const layers: string[] = [];
  for (const paint of [...(node.fills ?? [])].reverse()) {
    const url = imagePaints([paint]).length ? images[imageRefOf(paint) ?? ''] : undefined;
    if (url) {
      layers.push(`url("${url}")`);
    }
    if (ramp && !layers.includes(ramp) && gradient([paint]) === ramp) {
      layers.push(ramp);
    }
  }

  return layers;
}

function radiusOf(node: FigmaNode): string | null {
  const corners = node.rectangleCornerRadii;
  if (corners?.length === 4 && corners.some((corner) => corner !== corners[0])) {
    return corners.map(px).join(' ');
  }

  return node.cornerRadius ? px(node.cornerRadius) : null;
}

function dropShadows(node: FigmaNode): string[] {
  return (node.effects ?? []).filter((effect) => effect.type === 'DROP_SHADOW' && effect.visible !== false && effect.color).map((s) => `${px(s.offset?.x ?? 0)} ${px(s.offset?.y ?? 0)} ${px(s.radius ?? 0)} ${px(s.spread ?? 0)} ${colour(s.color!)}`);
}

function paintDecls(node: FigmaNode, sources: StyleSources): Decl[] {
  const decls: Decl[] = [];
  const fill = solid(node.fills);
  const ramp = gradient(node.fills);
  const layers = backgroundLayers(node, sources.images);
  if (layers.length) {
    decls.push(['background-image', plain(layers.join(', '))]);
  }
  if (layers.some((layer) => layer.startsWith('url('))) {
    decls.push(['background-size', plain('cover')], ['background-position', plain('center')]);
  }
  if (fill && !ramp) {
    decls.push(['background-color', paintValue(fill, node, 'fill', sources)]);
  }
  const radius = radiusOf(node);
  if (radius) {
    decls.push(['border-radius', plain(radius)]);
  }
  const shadows = [...strokeShadows(node), ...dropShadows(node)];
  if (shadows.length) {
    decls.push(['box-shadow', plain(shadows.join(', '))]);
  }
  decls.push(...strokeOutline(node));
  if (node.opacity !== undefined && node.opacity < 1) {
    decls.push(['opacity', plain(String(Math.round(node.opacity * 100) / 100))]);
  }

  return decls;
}

export function boxDecls(node: FigmaNode, parent: Frame, sources: StyleSources): Decl[] {
  return [...layoutDecls(node, parent), ...paintDecls(node, sources)];
}

export function textDecls(node: FigmaNode, parent: Frame, sources: StyleSources): Decl[] {
  const style = node.style ?? {};
  const decls: Decl[] = [];
  const family = style.fontFamily ? fontFamily(style.fontFamily) : null;
  if (family) {
    decls.push(['font-family', plain(family)]);
  }
  if (style.fontSize) {
    decls.push(['font-size', plain(px(style.fontSize))]);
  }
  if (style.fontWeight) {
    decls.push(['font-weight', plain(String(style.fontWeight))]);
  }
  if (style.lineHeightPx) {
    decls.push(['line-height', plain(px(style.lineHeightPx))]);
  }
  if (style.letterSpacing) {
    decls.push(['letter-spacing', plain(px(style.letterSpacing))]);
  }
  const align = TEXT_ALIGN[style.textAlignHorizontal ?? ''];
  if (align && align !== 'left') {
    decls.push(['text-align', plain(align)]);
  }
  const transform = TEXT_CASE[style.textCase ?? ''];
  if (transform) {
    decls.push(['text-transform', plain(transform)]);
  }
  const fill = solid(node.fills);
  if (fill) {
    decls.push(['color', paintValue(fill, node, 'fill', sources)]);
  }
  decls.push(...strokeText(node));

  return [...decls, ...sizeDecls(node, parent).filter(([property]) => TEXT_SIZE.has(property))];
}

export function vectorFill(node: FigmaNode): string | null {
  const fill = solid(node.fills);

  return fill ? colour(fill.color!, fill.opacity) : null;
}
