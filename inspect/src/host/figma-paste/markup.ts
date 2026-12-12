import { AddStyle, classAttribute } from '@feega/live-edit/add-node';
import { SPACING_STEPS, tailwindToken } from '@feega/live-edit/tailwind-property';
import type { SheetRule } from '@feega/plugin-api/protocol';
import type { FigmaMessage, FigmaNode, Guid, Paint, Rgba } from './clipboard';
import { FillRule, networkPath } from './vector-network';

export type PasteOptions = { file: string; style: AddStyle };
export type FigmaMarkup = { markup: string; sheet?: SheetRule };

type Decl = [property: string, value: string];
type Rule = { name: string; decls: Decl[] };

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
const INDENT = '  ';
const DIGITS = 100;
const OPAQUE = 1;
const BYTE = 255;
const PERCENT = 100;
const SHEET_MARKER = 'feega-figma';
const FALLBACK_NAME = 'layer';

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

const round = (n: number) => Math.round(n * DIGITS) / DIGITS;
const px = (n: number) => `${round(n)}px`;
const keyOf = (g: Guid) => `${g.sessionID}:${g.localID}`;
const channel = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * BYTE);
const hex = (c: Rgba) => `#${[c.r, c.g, c.b].map((v) => channel(v).toString(16).padStart(2, '0')).join('')}`;
const weightOf = (style: string) => WEIGHTS.find(([re]) => re.test(style))?.[1] ?? REGULAR;
const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const shown = (n: FigmaNode) => n.visible !== false;

function colourOf(paints: Paint[] | undefined): string | null {
  const top = paints?.filter((p) => p.visible !== false && p.type === 'SOLID' && p.color).at(-1);
  if (!top?.color) {
    return null;
  }

  const alpha = round(top.color.a * (top.opacity ?? OPAQUE));
  return alpha < OPAQUE ? `rgba(${channel(top.color.r)}, ${channel(top.color.g)}, ${channel(top.color.b)}, ${alpha})` : hex(top.color);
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

function placementOf(n: FigmaNode, layout: Layout): Decl[] {
  const free = layout === Layout.Free || (layout === Layout.Flow && n.stackPositioning === 'ABSOLUTE');
  if (free) {
    return [['position', 'absolute'], ['left', px(n.transform?.m02 ?? 0)], ['top', px(n.transform?.m12 ?? 0)]];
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

function sizeOf(n: FigmaNode, shape: Shape): Decl[] {
  const size = n.size ?? { x: 0, y: 0 };
  const row = n.stackMode === 'HORIZONTAL';
  const hugs = (sizing: string | undefined) => flows(n) && HUGGING.has(sizing ?? '');
  const widthHugs = shape === Shape.Text ? n.textAutoResize === 'WIDTH_AND_HEIGHT' : hugs(row ? n.stackPrimarySizing : n.stackCounterSizing);
  const heightHugs = shape === Shape.Text ? n.textAutoResize !== 'NONE' && n.textAutoResize !== 'TRUNCATE' : hugs(row ? n.stackCounterSizing : n.stackPrimarySizing);
  const decls: Decl[] = [];
  if (!widthHugs) {
    decls.push(['width', px(size.x)]);
  }
  if (!heightHugs) {
    decls.push(['height', px(size.y)]);
  }
  return decls;
}

function lookOf(n: FigmaNode): Decl[] {
  const decls: Decl[] = [];
  const fill = colourOf(n.fillPaints);
  if (fill) {
    decls.push(['background-color', fill]);
  }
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
  if (n.fontName) {
    decls.push(['font-family', `"${n.fontName.family}"`]);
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

const WEIGHT_NAMES: Record<string, string> = { '100': 'thin', '200': 'extralight', '300': 'light', '500': 'medium', '600': 'semibold', '700': 'bold', '800': 'extrabold', '900': 'black' };
const KEYWORDS: Record<string, string> = { 'display:flex': 'flex', 'flex-direction:column': 'flex-col', 'flex-wrap:wrap': 'flex-wrap', 'flex-grow:1': 'grow', 'align-self:stretch': 'self-stretch', 'position:absolute': 'absolute', 'position:relative': 'relative', 'overflow:hidden': 'overflow-hidden', 'margin:0': 'm-0', 'font-style:italic': 'italic' };
const PREFIXES: Record<string, string> = { 'background-color': 'bg', color: 'text', 'border-radius': 'rounded', 'font-size': 'text', 'line-height': 'leading', 'letter-spacing': 'tracking', 'text-align': 'text', 'text-decoration': '', 'justify-content': 'justify', 'align-items': 'items', padding: 'p', opacity: 'opacity', 'box-shadow': 'shadow' };
const SCALED: Record<string, string> = { width: 'w', height: 'h', gap: 'gap', left: 'left', top: 'top' };
const PX_PER_STEP = 4;
const PIXELS = /^(-?[\d.]+)px$/;
const KEYWORD_VALUE = /^[a-z-]+$/;

const spaced = (value: string) => value.replace(/\s+/g, '_');

function scaled(prefix: string, value: string): string {
  const step = Number(PIXELS.exec(value)?.[1]) / PX_PER_STEP;
  return SPACING_STEPS.includes(step) ? `${prefix}-${step}` : `${prefix}-[${value}]`;
}

const JUSTIFY_KEYWORDS: Record<string, string> = { 'flex-end': 'end', 'space-between': 'between' };

function utilityOf([property, value]: Decl): string {
  const keyword = KEYWORDS[`${property}:${value}`];
  if (keyword) {
    return keyword;
  }
  if (property === 'font-weight') {
    return `font-${WEIGHT_NAMES[value]}`;
  }
  if (property === 'font-family') {
    return `font-['${spaced(value.replace(/"/g, ''))}']`;
  }
  if (property in SCALED) {
    return scaled(SCALED[property], value);
  }
  const prefix = PREFIXES[property];
  if (prefix === undefined) {
    return tailwindToken(property, value);
  }
  const named = JUSTIFY_KEYWORDS[value] ?? value;
  const head = prefix ? `${prefix}-` : '';
  return KEYWORD_VALUE.test(named) && !named.includes('-') ? `${head}${named}` : `${head}[${spaced(value)}]`;
}

type Scene = { children: Map<string, FigmaNode[]>; blobs: Uint8Array[]; names: Map<string, number>; rules: Rule[]; options: PasteOptions };

function nameFor(n: FigmaNode, scene: Scene): string {
  const base = (n.name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^(\d)/, 'layer-$1') || FALLBACK_NAME;
  const seen = scene.names.get(base) ?? 0;
  scene.names.set(base, seen + 1);
  return seen ? `${base}-${seen + 1}` : base;
}

function classed(n: FigmaNode, decls: Decl[], scene: Scene): string {
  const tailwind = scene.options.style === AddStyle.Tailwind;
  if (tailwind) {
    return classAttribute(scene.options.file, decls.map(utilityOf).join(' '));
  }

  const name = nameFor(n, scene);
  scene.rules.push({ name, decls });
  return classAttribute(scene.options.file, name);
}

function vectorOf(n: FigmaNode, layout: Layout, scene: Scene, pad: string): string[] {
  const blob = n.vectorData?.vectorNetworkBlob;
  const normal = n.vectorData?.normalizedSize;
  const size = n.size ?? { x: 0, y: 0 };
  if (blob === undefined || !scene.blobs[blob] || !normal) {
    return [];
  }

  const { path, rule } = networkPath(scene.blobs[blob], { x: normal.x ? size.x / normal.x : 1, y: normal.y ? size.y / normal.y : 1 });
  if (!path) {
    return [];
  }

  const fill = colourOf(n.fillPaints) ?? 'none';
  const stroke = colourOf(n.strokePaints);
  const evenOdd = rule === FillRule.EvenOdd ? ' fill-rule="evenodd"' : '';
  const outline = stroke && n.strokeWeight ? ` stroke="${stroke}" stroke-width="${round(n.strokeWeight)}"` : '';
  const attrs = classed(n, [...placementOf(n, layout), ['width', px(size.x)], ['height', px(size.y)], ...opacityOf(n)], scene);
  return [`${pad}<svg${attrs} viewBox="0 0 ${round(size.x)} ${round(size.y)}" fill="none">`, `${pad}${INDENT}<path d="${path}" fill="${fill}"${evenOdd}${outline} />`, `${pad}</svg>`];
}

function rendered(n: FigmaNode, layout: Layout, scene: Scene, depth: number): string[] {
  const shape = SHAPES[n.type ?? ''];
  const pad = INDENT.repeat(depth);
  if (!shown(n) || !shape) {
    return [];
  }
  if (shape === Shape.Vector) {
    return vectorOf(n, layout, scene, pad);
  }
  if (shape === Shape.Text) {
    const attrs = classed(n, [...placementOf(n, layout), ['margin', '0'], ...sizeOf(n, shape), ...typeOf(n), ...opacityOf(n)], scene);
    return [`${pad}<p${attrs}>${escaped(n.textData?.characters ?? '')}</p>`];
  }

  const kids = (scene.children.get(keyOf(n.guid)) ?? []).filter(shown);
  const inner = flows(n) ? flowOf(n) : kids.length && layout !== Layout.Free ? [['position', 'relative'] as Decl] : [];
  const attrs = classed(n, [...placementOf(n, layout), ...inner, ...sizeOf(n, shape), ...lookOf(n), ...opacityOf(n)], scene);
  const childLayout = flows(n) ? Layout.Flow : Layout.Free;
  const body = kids.flatMap((kid) => rendered(kid, childLayout, scene, depth + 1));
  return body.length ? [`${pad}<div${attrs}>`, ...body, `${pad}</div>`] : [`${pad}<div${attrs}></div>`];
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

const sheetOf = (rules: Rule[], pasteID: number | undefined): SheetRule => ({
  marker: `${SHEET_MARKER}-${pasteID ?? rules[0].name}`,
  css: `/* ${SHEET_MARKER}-${pasteID ?? rules[0].name} */\n${rules.map((r) => `.${r.name} {\n${r.decls.map(([p, v]) => `  ${p}: ${v};`).join('\n')}\n}`).join('\n')}\n`
});

export function figmaMarkup(message: FigmaMessage, options: PasteOptions): FigmaMarkup | null {
  const children = childrenOf(message.nodes);
  const pages = message.nodes.filter((n) => n.type === PAGE && !n.internalOnly);
  const roots = pages.flatMap((page) => children.get(keyOf(page.guid)) ?? []);
  const scene: Scene = { children, blobs: message.blobs, names: new Map(), rules: [], options };
  const lines = roots.flatMap((root) => rendered(root, Layout.Root, scene, 0));
  if (!lines.length) {
    return null;
  }

  const markup = lines.join('\n');
  return scene.rules.length ? { markup, sheet: sheetOf(scene.rules, message.meta.pasteID) } : { markup };
}
