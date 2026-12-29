import { fontFamilyOf, idOf, numberOf } from '@feega/live-edit/known-values';
import { GradientKind, NodeKind, type Decl, type DesignNode, type SvgGradient } from '../design-paste/design-node';
import { pathData } from '../penpot-paste/penpot-path';
import { LUCIDE_STROKE, LUCIDE_VIEWBOX, lucidePathOf } from './lucide-icon';

export enum LeftOutKind {
  Image = 'image',
  Import = 'import',
  Icon = 'icon',
  Shader = 'shader',
  Glass = 'glass',
  MeshGradient = 'mesh_gradient',
  Browser = 'browser',
  Script = 'script',
  Note = 'note',
  Polygon = 'polygon',
  Unknown = 'unknown'
}

export type LeftOut = { kind: LeftOutKind; count: number };
export type PencilScene = { nodes: DesignNode[]; leftOut: LeftOut[]; sheetId: string };

type Json = Record<string, unknown>;
type Theme = Record<string, string>;
type PatchMap = Map<string, Json[]>;

enum ParentLayout {
  Root = 'root',
  Free = 'free',
  Row = 'row',
  Column = 'column'
}

enum Axis {
  Width = 'width',
  Height = 'height'
}

enum SizingKind {
  Fixed = 'fixed',
  Fit = 'fit',
  Fill = 'fill',
  None = 'none'
}

enum PositionMode {
  Flow = 'flow',
  Absolute = 'absolute'
}

enum DefaultFlag {
  True = 'true',
  False = 'false'
}

enum PaintTarget {
  Box = 'box',
  Text = 'text'
}

type Sizing = { kind: SizingKind; value: number };
export type ImageUrlOf = (url: string) => string | null;

type Walk = {
  imageUrl?: ImageUrlOf;
  nodes: Map<string, Json>;
  vars: Map<string, Json>;
  leftOut: Map<LeftOutKind, number>;
  stack: Set<string>;
  depth: number;
};

const MAX_DEPTH = 32;
const MAX_VAR_DEPTH = 16;
const DIGITS = 100;
const OPAQUE = 1;
const PERCENT = 100;
const BYTE = 255;
const HEX_BASE = 16;
const FULL_TURN = 360;
const HALF_TURN = 180;
const MIN_PAINTED_SIDE = 1;
const REGULAR_WEIGHT = 400;
const BOLD_WEIGHT = 700;
const WEIGHT_STEP = 100;
const LIGHTEST_WEIGHT = 100;
const HEAVIEST_WEIGHT = 900;
const FONT_FALLBACK = 'sans-serif';
const UNNAMED = 'layer';
const DEFAULT_SHADOW_COLOR = '#000000';
const DEFAULT_STROKE_ALIGN = 'center';

const HEX_SHORT = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;
const HEX_LONG = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i;
const FIT_RE = /^fit_content(?:\(\s*(-?[\d.]+)\s*\))?$/;
const FILL_RE = /^fill_container(?:\(\s*(-?[\d.]+)\s*\))?$/;

const JUSTIFY: Record<string, string> = {
  center: 'center',
  end: 'flex-end',
  space_between: 'space-between',
  space_around: 'space-around'
};
const ALIGN: Record<string, string> = { start: 'flex-start', center: 'center', end: 'flex-end' };
const DEFAULT_ALIGN_ITEMS = 'flex-start';
const TEXT_ALIGN: Record<string, string> = { center: 'center', right: 'right', justify: 'justify' };
const STROKE_OFFSET: Record<string, (width: number) => number> = {
  inner: (width) => -width,
  inside: (width) => -width,
  center: (width) => -width / 2,
  outer: () => 0,
  outside: () => 0
};
const LEFT_OUT_NODES: Record<string, LeftOutKind> = {
  script: LeftOutKind.Script,
  browser: LeftOutKind.Browser,
  note: LeftOutKind.Note,
  polygon: LeftOutKind.Polygon
};
const STROKE_SIDES = ['top', 'right', 'bottom', 'left'] as const;
const BORDER_BOX_PROPS = new Set(['padding', 'border', 'border-top', 'border-right', 'border-bottom', 'border-left']);
const PATH_TOKEN = /\s*(?:([MLHVCSQTAZ])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?))[\s,]*/iy;
const PATH_ARITY: Record<string, number> = { M: 2, L: 2, T: 2, C: 6, S: 4, Q: 4, H: 1, V: 1, A: 7, Z: 0 };
const LEFT_OUT_FILLS: Record<string, LeftOutKind> = {
  image: LeftOutKind.Image,
  shader: LeftOutKind.Shader,
  mesh_gradient: LeftOutKind.MeshGradient
};
const REF_OMIT = new Set(['type', 'ref', 'descendants', 'variant', 'reusable']);
const VAR_DEFAULTS: Record<string, unknown> = { color: '#000000', number: 0, string: '', boolean: false };

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const objectOf = (value: unknown): Json => (isObject(value) ? value : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined ? [] : [value]);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const round = (n: number) => Math.round(n * DIGITS) / DIGITS;
const px = (n: number) => `${round(n)}px`;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function markLeftOut(walk: Walk, kind: LeftOutKind, delta = 1): void {
  walk.leftOut.set(kind, (walk.leftOut.get(kind) ?? 0) + delta);
}

function defaultThemeOf(doc: Json): Theme {
  const theme: Theme = {};
  for (const [axis, values] of Object.entries(objectOf(doc.themes))) {
    const first = listOf(values).find((item) => typeof item === 'string');
    if (typeof first === 'string') {
      theme[axis] = first;
    }
  }

  return theme;
}

function mergeTheme(base: Theme, override: unknown): Theme {
  if (!isObject(override)) {
    return base;
  }

  const next: Theme = { ...base };
  for (const [axis, value] of Object.entries(override)) {
    if (typeof value === 'string') {
      next[axis] = value;
    }
  }

  return next;
}

function matchesTheme(entryTheme: unknown, active: Theme): boolean {
  if (!isObject(entryTheme)) {
    return true;
  }

  return Object.entries(entryTheme).every(([axis, value]) => active[axis] === value);
}

function resolveVar(value: unknown, theme: Theme, walk: Walk, seen: Set<string> = new Set()): unknown {
  if (typeof value !== 'string' || !value.startsWith('$')) {
    return value;
  }

  const name = value.slice(1);
  if (name.includes(':')) {
    markLeftOut(walk, LeftOutKind.Import);
    return undefined;
  }
  if (seen.has(name) || seen.size >= MAX_VAR_DEPTH) {
    return undefined;
  }

  const def = walk.vars.get(name);
  if (!def) {
    return undefined;
  }

  const nextSeen = new Set([...seen, name]);
  if (!Array.isArray(def.value)) {
    return resolveVar(def.value, theme, walk, nextSeen);
  }

  let matched: unknown = VAR_DEFAULTS[textOf(def.type)];
  for (const raw of def.value) {
    const entry = objectOf(raw);
    if (matchesTheme(entry.theme, theme)) {
      matched = entry.value;
    }
  }

  return resolveVar(matched, theme, walk, nextSeen);
}

function boolOf(value: unknown, fallback: DefaultFlag, theme: Theme, walk: Walk): boolean {
  const resolved = resolveVar(value, theme, walk);
  return typeof resolved === 'boolean' ? resolved : fallback === DefaultFlag.True;
}

function numOf(value: unknown, theme: Theme, walk: Walk): number {
  return numberOf(resolveVar(value, theme, walk));
}

function opacityValue(raw: unknown, theme: Theme, walk: Walk): number {
  if (raw === undefined) {
    return OPAQUE;
  }

  const isVar = typeof raw === 'string' && raw.startsWith('$');
  const resolved = resolveVar(raw, theme, walk);
  if (resolved === undefined) {
    return OPAQUE;
  }

  const value = numberOf(resolved);
  return clamp(isVar ? value / PERCENT : value, 0, OPAQUE);
}

function parseHex(raw: unknown, extraOpacity = OPAQUE): string | null {
  const text = textOf(raw).trim();
  const short = HEX_SHORT.exec(text);
  if (short) {
    const [r, g, b] = short.slice(1).map((c) => parseInt(`${c}${c}`, HEX_BASE));
    const alpha = round(clamp(extraOpacity, 0, OPAQUE));
    return alpha < OPAQUE ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `#${short.slice(1).map((c) => `${c}${c}`).join('').toLowerCase()}`;
  }

  const long = HEX_LONG.exec(text);
  if (!long) {
    return null;
  }

  const [r, g, b] = long.slice(1, 4).map((pair) => parseInt(pair, HEX_BASE));
  const hexAlpha = long[4] ? parseInt(long[4], HEX_BASE) / BYTE : OPAQUE;
  const alpha = round(clamp(hexAlpha * extraOpacity, 0, OPAQUE));
  return alpha < OPAQUE ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `#${long.slice(1, 4).join('').toLowerCase()}`;
}

function colourOf(raw: unknown, theme: Theme, walk: Walk, extraOpacity = OPAQUE): string | null {
  return parseHex(resolveVar(raw, theme, walk), extraOpacity);
}

function cssGradient(fill: Json, theme: Theme, walk: Walk): string | null {
  const kind = textOf(fill.gradientType);
  const opacity = opacityValue(fill.opacity, theme, walk);
  const stops = listOf(fill.colors)
    .map(objectOf)
    .map((stop) => {
      const colour = colourOf(stop.color, theme, walk, opacity);
      const pos = round(clamp(numOf(stop.position, theme, walk), 0, 1) * PERCENT);
      return colour ? `${colour} ${pos}%` : null;
    })
    .filter((stop): stop is string => stop !== null);

  if (!stops.length) {
    return null;
  }

  const list = stops.join(', ');
  const rotation = numOf(fill.rotation, theme, walk);
  const cssAngle = round(((-rotation % FULL_TURN) + FULL_TURN) % FULL_TURN);
  if (kind === 'linear') {
    return `linear-gradient(${cssAngle}deg, ${list})`;
  }
  if (kind === 'radial') {
    return `radial-gradient(${list})`;
  }
  if (kind === 'angular') {
    return `conic-gradient(from ${cssAngle}deg, ${list})`;
  }

  return null;
}

function svgGradient(fill: Json, width: number, height: number, theme: Theme, walk: Walk): SvgGradient | null {
  const kind = textOf(fill.gradientType);
  if (kind !== 'linear' && kind !== 'radial') {
    return null;
  }

  const opacity = opacityValue(fill.opacity, theme, walk);
  const stops = listOf(fill.colors)
    .map(objectOf)
    .map((stop) => ({
      offset: round(clamp(numOf(stop.position, theme, walk), 0, 1)),
      colour: colourOf(stop.color, theme, walk, OPAQUE) ?? DEFAULT_SHADOW_COLOR,
      opacity: round(opacity)
    }));

  if (!stops.length) {
    return null;
  }
  if (kind === 'radial') {
    const center = objectOf(fill.center);
    const cx = round((center.x === undefined ? 0.5 : numOf(center.x, theme, walk)) * width);
    const cy = round((center.y === undefined ? 0.5 : numOf(center.y, theme, walk)) * height);
    const r = round(Math.max(width, height) / 2);
    return { kind: GradientKind.Radial, attributes: [['gradientUnits', 'userSpaceOnUse'], ['cx', String(cx)], ['cy', String(cy)], ['r', String(r)]], stops };
  }

  const rad = ((-numOf(fill.rotation, theme, walk) * Math.PI) / HALF_TURN);
  const dx = Math.sin(rad) * (width / 2);
  const dy = -Math.cos(rad) * (height / 2);
  const cx = width / 2;
  const cy = height / 2;
  return {
    kind: GradientKind.Linear,
    attributes: [
      ['gradientUnits', 'userSpaceOnUse'],
      ['x1', String(round(cx - dx))],
      ['y1', String(round(cy - dy))],
      ['x2', String(round(cx + dx))],
      ['y2', String(round(cy + dy))]
    ],
    stops
  };
}

type PaintSummary = { solid: string | null; gradients: string[]; topGradient: Json | null; pictureSize: string | null };

const PICTURE_SIZING: Record<string, string> = { fit: 'contain', stretch: '100% 100%' };

function readFills(raw: unknown, theme: Theme, walk: Walk): PaintSummary {
  let solid: string | null = null;
  const gradients: string[] = [];
  let topGradient: Json | null = null;
  let pictureSize: string | null = null;

  for (const item of asList(raw)) {
    if (typeof item === 'string') {
      const parsed = colourOf(item, theme, walk);
      if (parsed) {
        solid = parsed;
      }
      continue;
    }

    const fill = objectOf(item);
    if (!boolOf(fill.enabled, DefaultFlag.True, theme, walk)) {
      continue;
    }

    const type = textOf(fill.type);
    const picture = type === 'image' ? walk.imageUrl?.(textOf(fill.url)) : null;
    if (picture) {
      gradients.push(`url("${picture}")`);
      pictureSize = PICTURE_SIZING[textOf(fill.mode)] ?? 'cover';
      continue;
    }
    if (type in LEFT_OUT_FILLS) {
      markLeftOut(walk, LEFT_OUT_FILLS[type]);
      continue;
    }
    if (type === 'color') {
      const parsed = colourOf(fill.color, theme, walk);
      if (parsed) {
        solid = parsed;
      }
      continue;
    }
    if (type === 'gradient') {
      const css = cssGradient(fill, theme, walk);
      if (css) {
        gradients.push(css);
        topGradient = fill;
      }
    }
  }

  return { solid, gradients, topGradient, pictureSize };
}

function radiusOf(node: Json, theme: Theme, walk: Walk): string | null {
  if (node.type === 'ellipse') {
    return '50%';
  }

  const raw = node.cornerRadius;
  if (raw === undefined) {
    return null;
  }
  if (Array.isArray(raw)) {
    const corners = raw.slice(0, 4).map((side) => Math.max(0, numOf(side, theme, walk)));
    if (corners.length < 4 || !corners.some(Boolean)) {
      return null;
    }

    return corners.every((c) => c === corners[0]) ? px(corners[0]) : corners.map(px).join(' ');
  }

  const single = Math.max(0, numOf(raw, theme, walk));
  return single > 0 ? px(single) : null;
}

type StrokeSpec = {
  colour: string;
  sides: Record<string, number> | null;
  width: number;
  align: string;
  dash: number[];
  cap: string;
};

function readStroke(node: Json, theme: Theme, walk: Walk): StrokeSpec | null {
  if (isObject(node.stroke) && 'thickness' in node.stroke && node.strokeWidth === undefined) {
    const colour = readFills(node.stroke.fill, theme, walk).solid;
    if (!colour) {
      return null;
    }

    const raw = node.stroke.thickness;
    const sides = isObject(raw)
      ? Object.fromEntries(STROKE_SIDES.map((side) => [side, Math.max(0, numOf(raw[side], theme, walk))]))
      : null;
    const width = sides ? Math.max(...Object.values(sides)) : Math.max(0, numOf(raw, theme, walk));
    const align = textOf(node.stroke.align) || 'inside';
    const dash = listOf(node.stroke.dash).map(numberOf).filter((n) => n > 0);
    return { colour, sides, width, align, dash, cap: textOf(node.stroke.cap) };
  }

  const colour = readFills(node.stroke, theme, walk).solid;
  if (!colour || node.strokeWidth === undefined) {
    return null;
  }

  const thickness = node.strokeWidth;
  const sides = isObject(thickness)
    ? Object.fromEntries(STROKE_SIDES.map((side) => [side, Math.max(0, numOf(thickness[side], theme, walk))]))
    : null;
  const width = sides ? Math.max(...Object.values(sides)) : Math.max(0, numOf(node.strokeWidth, theme, walk));
  const align = textOf(node.strokeAlignment) || DEFAULT_STROKE_ALIGN;
  const dash = listOf(node.strokeDash).map(numberOf).filter((n) => n > 0);
  return { colour, sides, width, align, dash, cap: textOf(node.strokeLinecap) };
}

function strokeDecls(node: Json, theme: Theme, walk: Walk): Decl[] {
  const spec = readStroke(node, theme, walk);
  if (!spec) {
    return [];
  }

  const style = spec.dash.length ? 'dashed' : 'solid';
  if (spec.sides) {
    const decls: Decl[] = [];
    for (const side of STROKE_SIDES) {
      const width = spec.sides[side];
      if (width > 0) {
        decls.push([`border-${side}`, `${px(width)} ${style} ${spec.colour}`]);
      }
    }

    return decls;
  }

  if (spec.width <= 0) {
    return [];
  }

  if (spec.align === 'inside') {
    return [['border', `${px(spec.width)} ${style} ${spec.colour}`]];
  }

  const align = spec.align in STROKE_OFFSET ? spec.align : DEFAULT_STROKE_ALIGN;
  return [['outline', `${px(spec.width)} ${style} ${spec.colour}`], ['outline-offset', px(STROKE_OFFSET[align](spec.width))]];
}

function effectsOf(node: Json, theme: Theme, walk: Walk): Decl[] {
  const shadows: string[] = [];
  const decls: Decl[] = [];

  for (const raw of asList(node.effect)) {
    const effect = objectOf(raw);
    if (!boolOf(effect.enabled, DefaultFlag.True, theme, walk)) {
      continue;
    }

    const type = textOf(effect.type);
    if (type === 'glass') {
      markLeftOut(walk, LeftOutKind.Glass);
      continue;
    }
    if (type === 'shader') {
      markLeftOut(walk, LeftOutKind.Shader);
      continue;
    }
    if (type === 'blur') {
      const radius = Math.max(0, numOf(effect.radius, theme, walk));
      if (radius > 0) {
        decls.push(['filter', `blur(${px(radius)})`]);
      }
      continue;
    }
    if (type === 'background_blur') {
      const radius = Math.max(0, numOf(effect.radius, theme, walk));
      if (radius > 0) {
        decls.push(['backdrop-filter', `blur(${px(radius)})`]);
      }
      continue;
    }
    if (type === 'shadow') {
      const offset = objectOf(effect.offset);
      const inset = effect.shadowType === 'inner' ? 'inset ' : '';
      const colour = colourOf(effect.color ?? DEFAULT_SHADOW_COLOR, theme, walk) ?? DEFAULT_SHADOW_COLOR;
      shadows.push(`${inset}${px(numOf(offset.x, theme, walk))} ${px(numOf(offset.y, theme, walk))} ${px(Math.max(0, numOf(effect.blur, theme, walk)))} 0px ${colour}`);
    }
  }

  if (shadows.length) {
    decls.push(['box-shadow', shadows.join(', ')]);
  }

  return decls;
}

function paddingOf(node: Json, theme: Theme, walk: Walk): Decl[] {
  const raw = node.padding;
  if (raw === undefined) {
    return [];
  }
  if (Array.isArray(raw)) {
    const nums = raw.map((side) => Math.max(0, numOf(side, theme, walk)));
    if (!nums.some(Boolean)) {
      return [];
    }
    if (nums.length === 2) {
      return [['padding', `${px(nums[0])} ${px(nums[1])}`]];
    }
    if (nums.length >= 4) {
      return [['padding', nums.slice(0, 4).map(px).join(' ')]];
    }
  }

  const single = Math.max(0, numOf(raw, theme, walk));
  return single > 0 ? [['padding', px(single)]] : [];
}

function parseSizing(raw: unknown, fallback: SizingKind, theme: Theme, walk: Walk): Sizing {
  const resolved = resolveVar(raw, theme, walk);
  if (resolved === undefined) {
    return { kind: fallback, value: 0 };
  }
  if (typeof resolved === 'string') {
    const fit = FIT_RE.exec(resolved.trim());
    if (fit) {
      return { kind: SizingKind.Fit, value: fit[1] ? numberOf(fit[1]) : 0 };
    }

    const fill = FILL_RE.exec(resolved.trim());
    if (fill) {
      return { kind: SizingKind.Fill, value: fill[1] ? numberOf(fill[1]) : 0 };
    }
  }

  const numeric = typeof resolved === 'number' ? (Number.isFinite(resolved) ? resolved : NaN) : NaN;
  if (Number.isFinite(numeric)) {
    return { kind: SizingKind.Fixed, value: Math.max(0, numeric) };
  }

  return { kind: fallback, value: 0 };
}

function isMainAxis(axis: Axis, parent: ParentLayout): boolean {
  return (parent === ParentLayout.Row && axis === Axis.Width) || (parent === ParentLayout.Column && axis === Axis.Height);
}

function axisSize(sizing: Sizing, axis: Axis, parent: ParentLayout, mode: PositionMode, ownLayout: ParentLayout = ParentLayout.Row): Decl[] {
  if (sizing.kind === SizingKind.Fill) {
    if (mode === PositionMode.Flow && isMainAxis(axis, parent)) {
      return [['flex', '1 1 0'], [axis === Axis.Width ? 'min-width' : 'min-height', '0']];
    }
    if (mode === PositionMode.Flow && (parent === ParentLayout.Row || parent === ParentLayout.Column)) {
      return [['align-self', 'stretch']];
    }

    return sizing.value > 0 ? [[axis, px(sizing.value)]] : [];
  }
  if (sizing.kind === SizingKind.Fixed) {
    const decls: Decl[] = [[axis, px(sizing.value)]];
    if (axis === Axis.Width && parent === ParentLayout.Root) {
      decls.push(['max-width', '100%']);
    }
    if (mode === PositionMode.Flow && isMainAxis(axis, parent)) {
      decls.push(['flex-shrink', '0']);
    }

    return decls;
  }
  if (sizing.kind === SizingKind.Fit) {
    const decls: Decl[] = [];
    if (ownLayout === ParentLayout.Free && sizing.value > 0) {
      decls.push([axis, px(sizing.value)]);
    } else if (axis === Axis.Width && parent === ParentLayout.Root) {
      decls.push(['width', 'fit-content']);
    }
    if (mode === PositionMode.Flow && isMainAxis(axis, parent)) {
      decls.push(['flex-shrink', '0']);
    }

    return decls;
  }

  return [];
}

function freeExtent(node: Json, axis: Axis, theme: Theme, walk: Walk): number {
  let maxEnd = 0;
  for (const child of listOf(node.children)) {
    if (!isObject(child)) {
      continue;
    }

    const start = numOf(axis === Axis.Width ? child.x : child.y, theme, walk);
    const size = numOf(axis === Axis.Width ? child.width : child.height, theme, walk);
    maxEnd = Math.max(maxEnd, start + size);
  }

  return maxEnd;
}

function boxSizeOf(node: Json, parent: ParentLayout, theme: Theme, walk: Walk, ownLayout: ParentLayout = ParentLayout.Row): Decl[] {
  const fallback = node.type === 'frame' || node.type === 'variants' ? SizingKind.Fit : SizingKind.None;
  const mode = node.layoutPosition === 'absolute' ? PositionMode.Absolute : PositionMode.Flow;
  const width = parseSizing(node.width, fallback, theme, walk);
  const height = parseSizing(node.height, fallback, theme, walk);

  if (ownLayout === ParentLayout.Free && width.kind === SizingKind.Fit && width.value <= 0) {
    width.value = freeExtent(node, Axis.Width, theme, walk);
  }
  if (ownLayout === ParentLayout.Free && height.kind === SizingKind.Fit && height.value <= 0) {
    height.value = freeExtent(node, Axis.Height, theme, walk);
  }

  return [...axisSize(width, Axis.Width, parent, mode, ownLayout), ...axisSize(height, Axis.Height, parent, mode, ownLayout)];
}

function placementOf(node: Json, parent: ParentLayout, theme: Theme, walk: Walk): Decl[] {
  const decls: Decl[] = [];
  const free = parent === ParentLayout.Free || (parent !== ParentLayout.Root && node.layoutPosition === 'absolute');
  if (free) {
    decls.push(['position', 'absolute'], ['left', px(numOf(node.x, theme, walk))], ['top', px(numOf(node.y, theme, walk))]);
  }

  const transforms: string[] = [];
  const rotation = round(numOf(node.rotation, theme, walk));
  if (rotation) {
    transforms.push(`rotate(${round(-rotation)}deg)`);
  }
  if (boolOf(node.flipX, DefaultFlag.False, theme, walk)) {
    transforms.push('scaleX(-1)');
  }
  if (boolOf(node.flipY, DefaultFlag.False, theme, walk)) {
    transforms.push('scaleY(-1)');
  }
  if (transforms.length) {
    decls.push(['transform-origin', '0 0'], ['transform', transforms.join(' ')]);
  }

  return decls;
}

function opacityDecls(node: Json, theme: Theme, walk: Walk): Decl[] {
  const value = opacityValue(node.opacity, theme, walk);
  return value < OPAQUE ? [['opacity', String(round(value))]] : [];
}

function flexDecls(node: Json, theme: Theme, walk: Walk): Decl[] {
  const decls: Decl[] = [['display', 'flex']];
  if (node.layout === 'vertical') {
    decls.push(['flex-direction', 'column']);
  }

  const gap = numOf(node.gap, theme, walk);
  if (gap > 0) {
    decls.push(['gap', px(gap)]);
  }

  decls.push(...paddingOf(node, theme, walk));
  const justify = JUSTIFY[textOf(node.justifyContent)];
  if (justify) {
    decls.push(['justify-content', justify]);
  }

  const align = ALIGN[textOf(node.alignItems)] ?? DEFAULT_ALIGN_ITEMS;
  decls.push(['align-items', align]);

  return decls;
}

function weightOf(raw: unknown, theme: Theme, walk: Walk): number {
  const resolved = resolveVar(raw, theme, walk);
  if (resolved === 'bold') {
    return BOLD_WEIGHT;
  }
  if (resolved === 'normal') {
    return REGULAR_WEIGHT;
  }

  const step = Math.round(numberOf(resolved) / WEIGHT_STEP) * WEIGHT_STEP;
  return step > 0 ? clamp(step, LIGHTEST_WEIGHT, HEAVIEST_WEIGHT) : REGULAR_WEIGHT;
}

function textDecls(node: Json, parent: ParentLayout, theme: Theme, walk: Walk): Decl[] {
  const growth = textOf(node.textGrowth) || 'auto';
  const mode = node.layoutPosition === 'absolute' ? PositionMode.Absolute : PositionMode.Flow;
  const decls: Decl[] = [...placementOf(node, parent, theme, walk), ['margin', '0']];

  if (growth === 'auto') {
    decls.push(['white-space', 'pre']);
  }
  if (growth === 'fixed-width' || growth === 'fixed-width-height') {
    decls.push(['white-space', 'pre-wrap']);
    decls.push(...axisSize(parseSizing(node.width, SizingKind.None, theme, walk), Axis.Width, parent, mode));
  }
  if (growth === 'fixed-width-height') {
    decls.push(...axisSize(parseSizing(node.height, SizingKind.None, theme, walk), Axis.Height, parent, mode));
  }

  const { solid } = readFills(node.fill, theme, walk);
  if (solid) {
    decls.push(['color', solid]);
  }

  const family = fontFamilyOf(resolveVar(node.fontFamily, theme, walk));
  if (family) {
    decls.push(['font-family', `"${family}", ${FONT_FALLBACK}`]);
  }

  const size = numOf(node.fontSize, theme, walk);
  if (size > 0) {
    decls.push(['font-size', px(size)]);
  }

  const weight = weightOf(node.fontWeight, theme, walk);
  if (weight !== REGULAR_WEIGHT) {
    decls.push(['font-weight', String(weight)]);
  }

  if (resolveVar(node.fontStyle, theme, walk) === 'italic') {
    decls.push(['font-style', 'italic']);
  }

  const lineHeight = numOf(node.lineHeight, theme, walk);
  if (lineHeight > 0) {
    decls.push(['line-height', String(round(lineHeight))]);
  }

  const tracking = numOf(node.letterSpacing, theme, walk);
  if (tracking) {
    decls.push(['letter-spacing', px(tracking)]);
  }

  const align = TEXT_ALIGN[textOf(node.textAlign)];
  if (align) {
    decls.push(['text-align', align]);
  }

  return [...decls, ...opacityDecls(node, theme, walk)];
}

function paintDecls(node: Json, target: PaintTarget, theme: Theme, walk: Walk): Decl[] {
  const decls: Decl[] = [];
  const { solid, gradients, pictureSize } = readFills(node.fill, theme, walk);
  if (solid && target === PaintTarget.Box) {
    decls.push(['background-color', solid]);
  }
  if (gradients.length && target === PaintTarget.Box) {
    decls.push(['background-image', [...gradients].reverse().join(', ')]);
    if (pictureSize) {
      decls.push(['background-size', pictureSize], ['background-position', 'center'], ['background-repeat', 'no-repeat']);
    }
  }

  const radius = radiusOf(node, theme, walk);
  if (radius) {
    decls.push(['border-radius', radius]);
  }

  decls.push(...strokeDecls(node, theme, walk), ...effectsOf(node, theme, walk));
  if (boolOf(node.clip, DefaultFlag.False, theme, walk)) {
    decls.push(['overflow', 'hidden']);
  }

  return decls;
}

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

function pathBounds(geometry: unknown): Bounds | null {
  if (typeof geometry !== 'string') {
    return null;
  }

  let cmd = '';
  let nums: number[] = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const mark = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };

  const flush = () => {
    if (!cmd) {
      return;
    }

    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;
    const arity = PATH_ARITY[upper];
    if (arity === 0) {
      cx = sx;
      cy = sy;
      nums = [];
      return;
    }

    for (let i = 0; i + arity <= nums.length; i += arity) {
      if (upper === 'H') {
        cx = rel ? cx + nums[i] : nums[i];
        mark(cx, cy);
        continue;
      }
      if (upper === 'V') {
        cy = rel ? cy + nums[i] : nums[i];
        mark(cx, cy);
        continue;
      }
      if (upper === 'A') {
        cx = rel ? cx + nums[i + 5] : nums[i + 5];
        cy = rel ? cy + nums[i + 6] : nums[i + 6];
        mark(cx, cy);
        continue;
      }

      for (let j = 0; j < arity; j += 2) {
        const pxVal = rel ? cx + nums[i + j] : nums[i + j];
        const pyVal = rel ? cy + nums[i + j + 1] : nums[i + j + 1];
        mark(pxVal, pyVal);
      }

      cx = rel ? cx + nums[i + arity - 2] : nums[i + arity - 2];
      cy = rel ? cy + nums[i + arity - 1] : nums[i + arity - 1];
      if (upper === 'M' && i === 0) {
        sx = cx;
        sy = cy;
      }
    }

    nums = [];
  };

  PATH_TOKEN.lastIndex = 0;
  while (PATH_TOKEN.lastIndex < geometry.length) {
    const token = PATH_TOKEN.exec(geometry);
    if (!token) {
      return null;
    }
    if (token[1]) {
      flush();
      cmd = token[1];
      continue;
    }

    nums.push(Number(token[2]));
  }
  flush();

  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}

function vectorOf(node: Json, parent: ParentLayout, theme: Theme, walk: Walk): DesignNode | null {
  const viewBox = listOf(node.viewBox).map(numberOf);
  const bounds = viewBox.length < 4 ? pathBounds(node.geometry) : null;
  const origin = viewBox.length >= 2
    ? { x: viewBox[0], y: viewBox[1] }
    : bounds
      ? { x: bounds.minX, y: bounds.minY }
      : { x: 0, y: 0 };
  const path = pathData(node.geometry, origin);
  if (!path) {
    return null;
  }

  const boundsWidth = bounds ? bounds.maxX - bounds.minX : 0;
  const boundsHeight = bounds ? bounds.maxY - bounds.minY : 0;
  const boxWidth = Math.max(numOf(node.width, theme, walk) || (viewBox[2] ?? boundsWidth), MIN_PAINTED_SIDE);
  const boxHeight = Math.max(numOf(node.height, theme, walk) || (viewBox[3] ?? boundsHeight), MIN_PAINTED_SIDE);
  const viewWidth = Math.max(viewBox[2] || boundsWidth || boxWidth, MIN_PAINTED_SIDE);
  const viewHeight = Math.max(viewBox[3] || boundsHeight || boxHeight, MIN_PAINTED_SIDE);
  const { solid, topGradient } = readFills(node.fill, theme, walk);
  const fill = (topGradient ? svgGradient(topGradient, viewWidth, viewHeight, theme, walk) : null) ?? solid ?? 'none';

  const spec = readStroke(node, theme, walk);
  const stroke = spec && spec.width > 0
    ? { colour: spec.colour, width: spec.width, round: spec.cap === 'round', dash: spec.dash.length ? spec.dash.join(' ') : undefined }
    : undefined;

  const mode = node.layoutPosition === 'absolute' ? PositionMode.Absolute : PositionMode.Flow;
  const shrink: Decl[] = mode === PositionMode.Flow && (parent === ParentLayout.Row || parent === ParentLayout.Column) ? [['flex-shrink', '0']] : [];
  const decls: Decl[] = [...placementOf(node, parent, theme, walk), ['width', px(boxWidth)], ['height', px(boxHeight)], ...shrink, ['overflow', 'visible'], ...opacityDecls(node, theme, walk)];
  return {
    kind: NodeKind.Vector,
    name: textOf(node.name) || UNNAMED,
    decls,
    art: { width: viewWidth, height: viewHeight, path, fill, evenOdd: node.fillRule === 'evenodd', stroke }
  };
}

function lineOf(node: Json, parent: ParentLayout, theme: Theme, walk: Walk): DesignNode[] {
  const spec = readStroke(node, theme, walk);
  if (!spec) {
    return [];
  }

  const thickness = Math.max(spec.width || MIN_PAINTED_SIDE, MIN_PAINTED_SIDE);
  const mode = node.layoutPosition === 'absolute' ? PositionMode.Absolute : PositionMode.Flow;
  const width = parseSizing(node.width, SizingKind.None, theme, walk);
  const height = parseSizing(node.height, SizingKind.None, theme, walk);
  const isHoriz = height.kind === SizingKind.None || (height.kind === SizingKind.Fixed && height.value <= 0);
  const isVert = width.kind === SizingKind.None || (width.kind === SizingKind.Fixed && width.value <= 0);

  if (isHoriz || isVert) {
    const wSizing = isVert ? { kind: SizingKind.Fixed, value: thickness } : width;
    const hSizing = isHoriz ? { kind: SizingKind.Fixed, value: thickness } : height;
    const decls: Decl[] = [
      ...placementOf(node, parent, theme, walk),
      ...axisSize(wSizing, Axis.Width, parent, mode),
      ...axisSize(hSizing, Axis.Height, parent, mode),
      ['background-color', spec.colour],
      ...opacityDecls(node, theme, walk)
    ];
    return [{ kind: NodeKind.Box, name: textOf(node.name) || UNNAMED, decls, children: [] }];
  }

  const boxWidth = Math.max(width.value, MIN_PAINTED_SIDE);
  const boxHeight = Math.max(height.value, MIN_PAINTED_SIDE);
  const decls: Decl[] = [
    ...placementOf(node, parent, theme, walk),
    ...axisSize({ kind: SizingKind.Fixed, value: boxWidth }, Axis.Width, parent, mode),
    ...axisSize({ kind: SizingKind.Fixed, value: boxHeight }, Axis.Height, parent, mode),
    ['overflow', 'visible'],
    ...opacityDecls(node, theme, walk)
  ];
  return [
    {
      kind: NodeKind.Vector,
      name: textOf(node.name) || UNNAMED,
      decls,
      art: {
        width: boxWidth,
        height: boxHeight,
        path: `M0,0L${round(boxWidth)},${round(boxHeight)}`,
        fill: 'none',
        evenOdd: false,
        stroke: { colour: spec.colour, width: thickness, round: spec.cap === 'round' }
      }
    }
  ];
}

function iconOf(node: Json, parent: ParentLayout, theme: Theme, walk: Walk): DesignNode[] {
  const family = textOf(node.iconFontFamily || node.library).toLowerCase();
  const iconName = textOf(node.iconFontName || node.icon);
  const sizeDecls = boxSizeOf(node, parent, theme, walk);
  const baseDecls: Decl[] = [...placementOf(node, parent, theme, walk), ...sizeDecls];
  const path = family === 'lucide' ? lucidePathOf(iconName) : null;

  if (!path) {
    markLeftOut(walk, LeftOutKind.Icon);
    return [{ kind: NodeKind.Box, name: textOf(node.name) || UNNAMED, decls: [...baseDecls, ...opacityDecls(node, theme, walk)], children: [] }];
  }

  const colour = readFills(node.fill, theme, walk).solid ?? 'currentColor';
  return [
    {
      kind: NodeKind.Vector,
      name: textOf(node.name) || UNNAMED,
      decls: [...baseDecls, ['overflow', 'visible'], ...opacityDecls(node, theme, walk)],
      art: {
        width: LUCIDE_VIEWBOX,
        height: LUCIDE_VIEWBOX,
        path,
        fill: 'none',
        evenOdd: false,
        stroke: { colour, width: LUCIDE_STROKE, round: true }
      }
    }
  ];
}

function applyPatches(raw: Json, patches: Json[]): Json {
  let node = raw;
  for (const patch of patches) {
    if (typeof patch.type === 'string') {
      node = patch;
      continue;
    }

    node = { ...node, ...patch };
  }

  return node;
}

function childPatchesOf(id: string, patches: PatchMap): PatchMap {
  const next: PatchMap = new Map();
  if (!id) {
    return next;
  }

  const prefix = `${id}/`;
  for (const [path, list] of patches) {
    if (path.startsWith(prefix)) {
      next.set(path.slice(prefix.length), list);
    }
  }

  return next;
}

function mergePatches(own: unknown, outer: PatchMap): PatchMap {
  const next: PatchMap = new Map();
  if (isObject(own)) {
    for (const [path, patch] of Object.entries(own)) {
      if (isObject(patch)) {
        next.set(path, [patch]);
      }
    }
  }

  for (const [path, list] of outer) {
    next.set(path, [...(next.get(path) ?? []), ...list]);
  }

  return next;
}

function pickVariant(variantsNode: Json, requested: unknown): Json | null {
  const axes = objectOf(variantsNode.reusable);
  const wanted: Theme = {};
  for (const [axis, values] of Object.entries(axes)) {
    const first = listOf(values).find((item) => typeof item === 'string');
    if (typeof first === 'string') {
      wanted[axis] = first;
    }
  }

  const req = objectOf(requested);
  for (const [axis, value] of Object.entries(req)) {
    if (typeof value === 'string') {
      wanted[axis] = value;
    }
  }

  const kids = listOf(variantsNode.children).map(objectOf);
  const matched = kids.find((kid) => {
    if (!isObject(kid.reusable)) {
      return false;
    }

    return Object.entries(kid.reusable).every(([axis, val]) => wanted[axis] === val);
  });

  return matched ?? kids[0] ?? null;
}

function expandRef(refNode: Json, parent: ParentLayout, theme: Theme, patches: PatchMap, walk: Walk): DesignNode[] {
  const refId = textOf(refNode.ref);
  if (!refId) {
    return [];
  }
  if (refId.includes(':')) {
    markLeftOut(walk, LeftOutKind.Import);
    return [];
  }
  if (walk.stack.has(refId) || walk.depth >= MAX_DEPTH) {
    return [];
  }

  const found = walk.nodes.get(refId);
  if (!found) {
    return [];
  }

  const target = found.type === 'variants' ? pickVariant(found, refNode.variant) : found;
  if (!target) {
    return [];
  }

  const overrides: Json = {};
  for (const [key, value] of Object.entries(refNode)) {
    if (!REF_OMIT.has(key)) {
      overrides[key] = value;
    }
  }

  const merged: Json = { ...target, ...overrides, type: target.type };
  const mergedTheme = mergeTheme(mergeTheme(theme, target.theme), refNode.theme);
  const nextPatches = mergePatches(refNode.descendants, patches);
  const nextWalk: Walk = { ...walk, stack: new Set([...walk.stack, refId]), depth: walk.depth + 1 };

  return buildNode(merged, parent, mergedTheme, nextPatches, nextWalk);
}

function ownLayoutOf(node: Json): ParentLayout {
  if (node.type === 'group') {
    return ParentLayout.Free;
  }
  if (node.layout === 'none') {
    return ParentLayout.Free;
  }
  if (node.layout === 'vertical') {
    return ParentLayout.Column;
  }

  return ParentLayout.Row;
}

function buildNode(raw: Json, parent: ParentLayout, theme: Theme, patches: PatchMap, walk: Walk): DesignNode[] {
  if (walk.depth >= MAX_DEPTH) {
    return [];
  }

  const id = textOf(raw.id);
  const node = id && patches.has(id) ? applyPatches(raw, patches.get(id)!) : raw;
  const nextTheme = mergeTheme(theme, node.theme);

  if (!boolOf(node.enabled, DefaultFlag.True, nextTheme, walk)) {
    return [];
  }

  const type = textOf(node.type);
  if (type === 'ref') {
    return expandRef(node, parent, nextTheme, childPatchesOf(id, patches), walk);
  }
  if (type === 'icon' || type === 'icon_font') {
    return iconOf(node, parent, nextTheme, walk);
  }
  if (type === 'line') {
    return lineOf(node, parent, nextTheme, walk);
  }
  if (type in LEFT_OUT_NODES) {
    markLeftOut(walk, LEFT_OUT_NODES[type]);
    return [];
  }
  if (type === 'path') {
    const vector = vectorOf(node, parent, nextTheme, walk);
    return vector ? [vector] : [];
  }
  if (type === 'text') {
    const content = textOf(node.content).replace(/\r\n?/g, '\n');
    return [{ kind: NodeKind.Text, name: textOf(node.name) || UNNAMED, decls: textDecls(node, parent, nextTheme, walk), text: content }];
  }
  if (type === 'rectangle' || type === 'ellipse') {
    const look = paintDecls(node, PaintTarget.Box, nextTheme, walk);
    const boxSizing: Decl[] = look.some(([p]) => BORDER_BOX_PROPS.has(p)) ? [['box-sizing', 'border-box']] : [];
    const decls: Decl[] = [...placementOf(node, parent, nextTheme, walk), ...boxSizeOf(node, parent, nextTheme, walk), ...boxSizing, ...look, ...opacityDecls(node, nextTheme, walk)];
    return [{ kind: NodeKind.Box, name: textOf(node.name) || UNNAMED, decls, children: [] }];
  }
  if (type !== 'frame' && type !== 'group' && type !== 'variants') {
    markLeftOut(walk, LeftOutKind.Unknown);
    return [];
  }

  const ownLayout = ownLayoutOf(node);
  const nextWalk: Walk = { ...walk, depth: walk.depth + 1 };
  const children = listOf(node.children).filter(isObject).flatMap((child) => buildNode(child, ownLayout, nextTheme, patches, nextWalk));
  const inner = ownLayout === ParentLayout.Free
    ? (children.length && parent !== ParentLayout.Free ? [['position', 'relative'] as Decl] : [])
    : flexDecls(node, nextTheme, walk);
  const look = type === 'group' ? effectsOf(node, nextTheme, walk) : paintDecls(node, PaintTarget.Box, nextTheme, walk);
  const needsBorderBox = [...inner, ...look].some(([p]) => BORDER_BOX_PROPS.has(p));
  const boxSizing: Decl[] = needsBorderBox ? [['box-sizing', 'border-box']] : [];
  const decls: Decl[] = [...placementOf(node, parent, nextTheme, walk), ...inner, ...boxSizeOf(node, parent, nextTheme, walk, ownLayout), ...boxSizing, ...look, ...opacityDecls(node, nextTheme, walk)];

  return [{ kind: NodeKind.Box, name: textOf(node.name) || UNNAMED, decls, children }];
}

function indexTree(node: unknown, map: Map<string, Json>, depth = 0): void {
  if (!isObject(node) || depth >= MAX_DEPTH) {
    return;
  }

  const id = textOf(node.id);
  if (id && !map.has(id)) {
    map.set(id, node);
  }

  for (const child of listOf(node.children)) {
    indexTree(child, map, depth + 1);
  }
}

export function pencilScene(file: unknown, frameId: string, theme?: Theme, imageUrl?: ImageUrlOf): PencilScene | null {
  if (!isObject(file)) {
    return null;
  }

  const nodes = new Map<string, Json>();
  for (const page of listOf(file.children)) {
    indexTree(page, nodes);
  }

  const root = nodes.get(frameId);
  if (!root || root.type === 'page') {
    return null;
  }

  const vars = new Map<string, Json>();
  for (const [name, def] of Object.entries(objectOf(file.variables))) {
    if (isObject(def)) {
      vars.set(name, def);
    }
  }

  const leftOut = new Map<LeftOutKind, number>();
  const imports = Object.keys(objectOf(file.imports));
  if (imports.length) {
    leftOut.set(LeftOutKind.Import, imports.length);
  }

  const walk: Walk = { nodes, vars, leftOut, stack: new Set(), depth: 0, imageUrl };
  const activeTheme = mergeTheme(defaultThemeOf(file), theme);
  const built = buildNode(root, ParentLayout.Root, activeTheme, new Map(), walk);
  const report: LeftOut[] = [...leftOut.entries()].map(([kind, count]) => ({ kind, count }));

  return { nodes: built, leftOut: report, sheetId: idOf(frameId) };
}
