import { fontFamilyOf, numberOf } from '@feega/live-edit/known-values';
import { NodeKind, type Decl, type DesignNode } from '../design-paste/design-node';
import { DesignTool } from '../design-tool';
import { designMarkup, type DesignMarkup, type PasteOptions } from '../design-paste/emit';
import type { FigmaMessage, FigmaNode, Guid, Matrix, NodePatch, Paint, Rgba } from './clipboard';
import { gradientOf, isGradient, svgGradientOf } from './gradient';
import { FillRule, networkPath } from './vector-network';

enum Layout {
  Root = 'root',
  Free = 'free',
  Flow = 'flow'
}

enum Shape {
  Box = 'box',
  Text = 'text',
  Vector = 'vector'
}

const SHAPES: Record<string, Shape> = {
  FRAME: Shape.Box,
  GROUP: Shape.Box,
  SECTION: Shape.Box,
  INSTANCE: Shape.Box,
  SYMBOL: Shape.Box,
  COMPONENT: Shape.Box,
  COMPONENT_SET: Shape.Box,
  RECTANGLE: Shape.Box,
  ROUNDED_RECTANGLE: Shape.Box,
  ELLIPSE: Shape.Box,
  TEXT: Shape.Text,
  VECTOR: Shape.Vector,
  STAR: Shape.Vector,
  LINE: Shape.Vector,
  REGULAR_POLYGON: Shape.Vector
};

const PAGE = 'CANVAS';
const DIGITS = 100;
const OPAQUE = 1;
const BYTE = 255;
const PERCENT = 100;
const FONT_FALLBACK = 'sans-serif';
const HALF_TURN = 180;
const NO_ROTATION = 0.01;
const FULL_TURN = 2 * Math.PI;
const PATH_SEPARATOR = '/';

const JUSTIFY: Record<string, string> = { CENTER: 'center', MAX: 'flex-end', SPACE_BETWEEN: 'space-between', SPACE_EVENLY: 'space-between' };
const ALIGN: Record<string, string> = { CENTER: 'center', MAX: 'flex-end', BASELINE: 'baseline' };
const TEXT_ALIGN: Record<string, string> = { CENTER: 'center', RIGHT: 'right', JUSTIFIED: 'justify' };
const DECORATION: Record<string, string> = { UNDERLINE: 'underline', STRIKETHROUGH: 'line-through' };
const HUGGING = new Set(['RESIZE_TO_FIT', 'RESIZE_TO_FIT_WITH_IMPLICIT_SIZE']);
const SHADOWS: Record<string, string> = { DROP_SHADOW: '', INNER_SHADOW: 'inset ' };

const WEIGHTS: [RegExp, number][] = [
  [/thin|hairline/i, 100],
  [/extra ?light|ultra ?light/i, 200],
  [/light/i, 300],
  [/medium/i, 500],
  [/semi ?bold|demi ?bold/i, 600],
  [/extra ?bold|ultra ?bold/i, 800],
  [/black|heavy/i, 900],
  [/bold/i, 700]
];
const REGULAR = 400;

const round = (n: number) => Math.round(numberOf(n) * DIGITS) / DIGITS;
const px = (n: number) => `${round(n)}px`;
const keyOf = (g: Guid) => `${g.sessionID}:${g.localID}`;
const channel = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * BYTE);
const hex = (c: Rgba) => `#${[c.r, c.g, c.b].map((v) => channel(v).toString(16).padStart(2, '0')).join('')}`;
const weightOf = (style: string) => WEIGHTS.find(([re]) => re.test(style))?.[1] ?? REGULAR;
const shown = (n: FigmaNode) => n.visible !== false;

function rgbaOf(color: Rgba, opacity: number): string {
  const alpha = round(color.a * opacity);
  return alpha < OPAQUE ? `rgba(${channel(color.r)}, ${channel(color.g)}, ${channel(color.b)}, ${alpha})` : hex(color);
}

const isSolid = (p: Paint) => p.visible !== false && p.type === 'SOLID' && Boolean(p.color);

function colourOf(paints: Paint[] | undefined): string | null {
  const top = paints?.filter(isSolid).at(-1);
  return top?.color ? rgbaOf(top.color, top.opacity ?? OPAQUE) : null;
}

const covers = (p: Paint) => isSolid(p) && p.color!.a * (p.opacity ?? OPAQUE) >= OPAQUE;

function backgroundOf(n: FigmaNode): Decl[] {
  const paints = (n.fillPaints ?? []).filter((p) => p.visible !== false);
  const cover = paints.findLastIndex(covers);
  const above = paints.slice(cover + 1).filter(isGradient);
  const decls: Decl[] = [];
  const fill = colourOf(paints);
  if (fill) {
    decls.push(['background-color', fill]);
  }
  if (above.length) {
    decls.push(['background-image', above.reverse().map((p) => gradientOf(p, n.size ?? { x: 0, y: 0 }, rgbaOf)).join(', ')]);
  }
  return decls;
}

function radiusOf(n: FigmaNode): string | null {
  if (n.type === 'ELLIPSE') {
    return '50%';
  }

  const all = n.cornerRadius ?? 0;
  if (!n.rectangleCornerRadiiIndependent) {
    return all ? px(all) : null;
  }

  const corners = [n.rectangleTopLeftCornerRadius, n.rectangleTopRightCornerRadius, n.rectangleBottomRightCornerRadius, n.rectangleBottomLeftCornerRadius].map((r) => px(r ?? all));
  return corners.join(' ');
}

function shadowOf(n: FigmaNode): string | null {
  const shadows = (n.effects ?? []).filter((e) => e.visible !== false && e.type in SHADOWS && e.color);
  if (!shadows.length) {
    return null;
  }

  return shadows.map((e) => `${SHADOWS[e.type]}${px(e.offset?.x ?? 0)} ${px(e.offset?.y ?? 0)} ${px(e.radius ?? 0)} ${px(e.spread ?? 0)} ${colourOf([{ type: 'SOLID', color: e.color }])}`).join(', ');
}

const rotationOf = (m: Matrix | undefined) => {
  const degrees = m ? round((Math.atan2(m.m10, m.m00) * HALF_TURN) / Math.PI) : 0;
  return Math.abs(degrees) > NO_ROTATION ? degrees : 0;
};

function placementOf(n: FigmaNode, layout: Layout): Decl[] {
  const free = layout === Layout.Free || (layout === Layout.Flow && n.stackPositioning === 'ABSOLUTE');
  if (free) {
    const at: Decl[] = [['position', 'absolute'], ['left', px(n.transform?.m02 ?? 0)], ['top', px(n.transform?.m12 ?? 0)]];
    const turn = rotationOf(n.transform);
    return turn ? [...at, ['transform-origin', '0 0'], ['transform', `rotate(${turn}deg)`]] : at;
  }

  const item: Decl[] = [];
  if (layout === Layout.Flow && (n.stackChildPrimaryGrow ?? 0) > 0) {
    item.push(['flex-grow', '1']);
  }
  if (layout === Layout.Flow && n.stackChildAlignSelf === 'STRETCH') {
    item.push(['align-self', 'stretch']);
  }
  return item;
}

function flowOf(n: FigmaNode): Decl[] {
  const left = n.stackHorizontalPadding ?? n.stackPadding ?? 0;
  const top = n.stackVerticalPadding ?? n.stackPadding ?? 0;
  const padding = [top, n.stackPaddingRight ?? left, n.stackPaddingBottom ?? top, left];
  const decls: Decl[] = [['display', 'flex']];
  if (n.stackMode === 'VERTICAL') {
    decls.push(['flex-direction', 'column']);
  }
  if (n.stackWrap === 'WRAP') {
    decls.push(['flex-wrap', 'wrap']);
  }
  if (n.stackSpacing) {
    decls.push(['gap', px(n.stackSpacing)]);
  }
  if (padding.some(Boolean)) {
    decls.push(['padding', padding.map(px).join(' ')]);
  }
  const justify = JUSTIFY[n.stackPrimaryAlignItems ?? ''];
  if (justify) {
    decls.push(['justify-content', justify]);
  }
  const align = ALIGN[n.stackCounterAlignItems ?? ''];
  if (align) {
    decls.push(['align-items', align]);
  }
  return decls;
}

const flows = (n: FigmaNode) => n.stackMode === 'HORIZONTAL' || n.stackMode === 'VERTICAL';

function sizeOf(n: FigmaNode, shape: Shape, layout: Layout): Decl[] {
  const size = n.size ?? { x: 0, y: 0 };
  const row = n.stackMode === 'HORIZONTAL';
  const hugs = (sizing: string | undefined) => flows(n) && HUGGING.has(sizing ?? '');
  const widthHugs = shape === Shape.Text ? n.textAutoResize === 'WIDTH_AND_HEIGHT' : hugs(row ? n.stackPrimarySizing : n.stackCounterSizing);
  const heightHugs = shape === Shape.Text ? n.textAutoResize !== 'NONE' && n.textAutoResize !== 'TRUNCATE' : hugs(row ? n.stackCounterSizing : n.stackPrimarySizing);
  const decls: Decl[] = [];
  if (!widthHugs) {
    decls.push(['width', px(size.x)]);
  }
  if (!widthHugs && layout === Layout.Root) {
    decls.push(['max-width', '100%']);
  }
  if (!heightHugs) {
    decls.push(['height', px(size.y)]);
  }
  return decls;
}

function lookOf(n: FigmaNode): Decl[] {
  const decls: Decl[] = backgroundOf(n);
  const radius = radiusOf(n);
  if (radius) {
    decls.push(['border-radius', radius]);
  }
  const stroke = colourOf(n.strokePaints);
  if (stroke && n.strokeWeight) {
    decls.push(['outline', `${px(n.strokeWeight)} solid ${stroke}`], ['outline-offset', px(-n.strokeWeight)]);
  }
  const shadow = shadowOf(n);
  if (shadow) {
    decls.push(['box-shadow', shadow]);
  }
  if (n.frameMaskDisabled === false) {
    decls.push(['overflow', 'hidden']);
  }
  return decls;
}

function typeOf(n: FigmaNode): Decl[] {
  const decls: Decl[] = [];
  const colour = colourOf(n.fillPaints);
  if (colour) {
    decls.push(['color', colour]);
  }
  const family = fontFamilyOf(n.fontName?.family);
  if (family) {
    decls.push(['font-family', `"${family}", ${FONT_FALLBACK}`]);
  }
  if (n.fontSize) {
    decls.push(['font-size', px(n.fontSize)]);
  }
  const weight = weightOf(n.fontName?.style ?? '');
  if (weight !== REGULAR) {
    decls.push(['font-weight', String(weight)]);
  }
  if (/italic/i.test(n.fontName?.style ?? '')) {
    decls.push(['font-style', 'italic']);
  }
  if (n.lineHeight?.units === 'PIXELS') {
    decls.push(['line-height', px(n.lineHeight.value)]);
  }
  if (n.lineHeight?.units === 'PERCENT' && n.lineHeight.value !== PERCENT) {
    decls.push(['line-height', String(round(n.lineHeight.value / PERCENT))]);
  }
  if (n.letterSpacing?.value) {
    decls.push(['letter-spacing', n.letterSpacing.units === 'PIXELS' ? px(n.letterSpacing.value) : `${round(n.letterSpacing.value / PERCENT)}em`]);
  }
  const align = TEXT_ALIGN[n.textAlignHorizontal ?? ''];
  if (align) {
    decls.push(['text-align', align]);
  }
  const decoration = DECORATION[n.textDecoration ?? ''];
  if (decoration) {
    decls.push(['text-decoration', decoration]);
  }
  return decls;
}

function opacityOf(n: FigmaNode): Decl[] {
  return (n.opacity ?? OPAQUE) < OPAQUE ? [['opacity', String(round(n.opacity ?? OPAQUE))]] : [];
}

type Scene = { byKey: Map<string, FigmaNode>; children: Map<string, FigmaNode[]>; blobs: Uint8Array[] };

type Scope = { trail: string[]; patches: Map<string, NodePatch[]> } | null;

const overrideKeyOf = (n: FigmaNode) => keyOf(n.overrideKey ?? n.guid);

function withPatch(n: FigmaNode, patch: NodePatch): FigmaNode {
  const fields: NodePatch = { ...patch };
  delete fields.guidPath;
  return { ...n, ...fields, ...(patch.textData ? { textData: { ...n.textData, ...patch.textData } } : {}) };
}

const patched = (n: FigmaNode, scope: Scope) => (scope ? (scope.patches.get([...scope.trail, overrideKeyOf(n)].join(PATH_SEPARATOR)) ?? []).reduce(withPatch, n) : n);

function instanceScope(n: FigmaNode, scope: Scope): Scope {
  const trail = scope ? [...scope.trail, overrideKeyOf(n)] : [];
  const patches = new Map<string, NodePatch[]>();
  for (const patch of [...(n.derivedSymbolData ?? []), ...(n.symbolData?.symbolOverrides ?? [])]) {
    const key = [...trail, ...(patch.guidPath?.guids ?? []).map(keyOf)].join(PATH_SEPARATOR);
    patches.set(key, [...(patches.get(key) ?? []), patch]);
  }
  for (const [key, outer] of scope?.patches ?? []) {
    patches.set(key, [...(patches.get(key) ?? []), ...outer]);
  }
  return { trail, patches };
}

type Outline = { path: string; rule: FillRule };

function networkOf(n: FigmaNode, scene: Scene): Outline | null {
  const blob = n.vectorData?.vectorNetworkBlob;
  const normal = n.vectorData?.normalizedSize;
  const size = n.size ?? { x: 0, y: 0 };
  if (blob === undefined || !scene.blobs[blob] || !normal) {
    return null;
  }

  const outline = networkPath(scene.blobs[blob], { x: normal.x ? size.x / normal.x : 1, y: normal.y ? size.y / normal.y : 1 });
  return outline.path ? outline : null;
}

const isSlice = (n: FigmaNode) => Boolean(n.arcData && (n.arcData.innerRadius > 0 || Math.abs(n.arcData.endingAngle - n.arcData.startingAngle) < FULL_TURN - NO_ROTATION));

function sliceOf(n: FigmaNode): Outline {
  const { startingAngle, endingAngle, innerRadius } = n.arcData!;
  const size = n.size ?? { x: 0, y: 0 };
  const [rx, ry] = [size.x / 2, size.y / 2];
  const point = (angle: number, scale: number) => `${round(rx + rx * scale * Math.cos(angle))} ${round(ry + ry * scale * Math.sin(angle))}`;
  const sweep = endingAngle - startingAngle;
  const large = Math.abs(sweep) > Math.PI ? 1 : 0;
  const forward = sweep > 0 ? 1 : 0;
  const outer = `M${point(startingAngle, 1)} A${round(rx)} ${round(ry)} 0 ${large} ${forward} ${point(endingAngle, 1)}`;
  if (!innerRadius) {
    return { path: `${outer} L${round(rx)} ${round(ry)} Z`, rule: FillRule.NonZero };
  }

  const inner = `L${point(endingAngle, innerRadius)} A${round(rx * innerRadius)} ${round(ry * innerRadius)} 0 ${large} ${1 - forward} ${point(startingAngle, innerRadius)} Z`;
  return { path: `${outer} ${inner}`, rule: FillRule.NonZero };
}

function vectorOf(n: FigmaNode, { path, rule }: Outline, layout: Layout): DesignNode {
  const size = n.size ?? { x: 0, y: 0 };
  const top = n.fillPaints?.filter((p) => p.visible !== false).at(-1);
  const fill = top && isGradient(top) ? svgGradientOf(top, size, hex) : (colourOf(n.fillPaints) ?? 'none');
  const stroke = colourOf(n.strokePaints);
  const decls: Decl[] = [...placementOf(n, layout), ['width', px(size.x)], ['height', px(size.y)], ['overflow', 'visible'], ...opacityOf(n)];
  const art = { width: size.x, height: size.y, path, fill, evenOdd: rule === FillRule.EvenOdd, stroke: stroke && n.strokeWeight ? { colour: stroke, width: n.strokeWeight } : undefined };
  return { kind: NodeKind.Vector, name: n.name, decls, art };
}

function nodeOf(raw: FigmaNode, layout: Layout, scene: Scene, scope: Scope): DesignNode[] {
  const own = patched(raw, scope);
  const symbol = own.type === 'INSTANCE' && own.symbolData?.symbolID ? scene.byKey.get(keyOf(own.symbolData.symbolID)) : undefined;
  const n: FigmaNode = symbol ? { ...symbol, ...own } : own;
  const shape = SHAPES[n.type ?? ''];
  if (!shown(n) || !shape) {
    return [];
  }
  if (shape === Shape.Vector) {
    const network = networkOf(n, scene);
    return network ? [vectorOf(n, network, layout)] : [];
  }
  if (isSlice(n)) {
    return [vectorOf(n, sliceOf(n), layout)];
  }
  if (shape === Shape.Text) {
    const decls: Decl[] = [...placementOf(n, layout), ['margin', '0'], ...sizeOf(n, shape, layout), ...typeOf(n), ...opacityOf(n)];
    return [{ kind: NodeKind.Text, name: n.name, decls, text: n.textData?.characters ?? '' }];
  }

  const drawn = scene.children.get(keyOf(n.guid)) ?? [];
  const expands = !drawn.length && symbol !== undefined;
  const kids = expands ? (scene.children.get(keyOf(symbol.guid)) ?? []) : drawn;
  const within = expands ? instanceScope(own, scope) : scope;
  const inner = flows(n) ? flowOf(n) : kids.length && layout !== Layout.Free ? [['position', 'relative'] as Decl] : [];
  const decls: Decl[] = [...placementOf(n, layout), ...inner, ...sizeOf(n, shape, layout), ...lookOf(n), ...opacityOf(n)];
  const childLayout = flows(n) ? Layout.Flow : Layout.Free;
  return [{ kind: NodeKind.Box, name: n.name, decls, children: kids.flatMap((kid) => nodeOf(kid, childLayout, scene, within)) }];
}

function childrenOf(nodes: FigmaNode[]): Map<string, FigmaNode[]> {
  const children = new Map<string, FigmaNode[]>();
  for (const n of nodes) {
    if (!n.parentIndex) {
      continue;
    }
    const key = keyOf(n.parentIndex.guid);
    children.set(key, [...(children.get(key) ?? []), n]);
  }
  for (const list of children.values()) {
    list.sort((a, b) => ((a.parentIndex?.position ?? '') < (b.parentIndex?.position ?? '') ? -1 : 1));
  }
  return children;
}

export function figmaMarkup(message: FigmaMessage, options: PasteOptions): DesignMarkup | null {
  const children = childrenOf(message.nodes);
  const pages = message.nodes.filter((n) => n.type === PAGE && !n.internalOnly);
  const roots = pages.flatMap((page) => children.get(keyOf(page.guid)) ?? []);
  const byKey = new Map(message.nodes.map((n) => [keyOf(n.guid), n]));
  const scene: Scene = { byKey, children, blobs: message.blobs };

  return designMarkup(roots.flatMap((root) => nodeOf(root, Layout.Root, scene, null)), options, DesignTool.Figma, message.meta.pasteID);
}
