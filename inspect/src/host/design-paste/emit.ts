import { AddStyle, classAttribute, isJsxFile } from '@feega/live-edit/add-node';
import { idOf, numberOf } from '@feega/live-edit/known-values';
import { SPACING_STEPS, tailwindToken } from '@feega/live-edit/tailwind-property';
import type { SheetRule } from '@feega/plugin-api/protocol';
import type { DesignTool } from '../design-tool';
import { NodeKind, type Decl, type DesignNode, type SvgArt, type SvgGradient, type VectorNode } from './design-node';

export type PasteOptions = { file: string; style: AddStyle };
export type DesignMarkup = { markup: string; sheet?: SheetRule };

type Rule = { name: string; decls: Decl[] };
type Emit = { names: Map<string, number>; rules: Rule[]; options: PasteOptions };

const INDENT = '  ';
const DIGITS = 100;
const OPAQUE = 1;
const FALLBACK_NAME = 'layer';

const round = (n: number) => Math.round(numberOf(n) * DIGITS) / DIGITS;
const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '{': '&#123;', '}': '&#125;', '`': '&#96;' };
const escaped = (text: string) => text.replace(/[&<>{}`]/g, (c) => ENTITIES[c]);
const SVG_JSX: Record<string, string> = { 'fill-rule': 'fillRule', 'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin', 'stroke-dasharray': 'strokeDasharray', 'stop-color': 'stopColor', 'stop-opacity': 'stopOpacity' };

const WEIGHT_NAMES: Record<string, string> = { '100': 'thin', '200': 'extralight', '300': 'light', '400': 'normal', '500': 'medium', '600': 'semibold', '700': 'bold', '800': 'extrabold', '900': 'black' };
const KEYWORDS: Record<string, string> = { 'display:flex': 'flex', 'display:grid': 'grid', 'flex-direction:column': 'flex-col', 'flex-wrap:wrap': 'flex-wrap', 'flex-grow:1': 'grow', 'align-self:stretch': 'self-stretch', 'position:absolute': 'absolute', 'position:relative': 'relative', 'overflow:hidden': 'overflow-hidden', 'margin:0': 'm-0', 'max-width:100%': 'max-w-full', 'font-style:italic': 'italic' };
const PREFIXES: Record<string, string> = { 'background-color': 'bg', 'background-image': 'bg', color: 'text', 'border-radius': 'rounded', 'font-size': 'text', 'line-height': 'leading', 'letter-spacing': 'tracking', 'text-align': 'text', 'text-decoration': '', 'justify-content': 'justify', 'align-items': 'items', padding: 'p', opacity: 'opacity', 'box-shadow': 'shadow' };
const SCALED: Record<string, string> = { width: 'w', height: 'h', gap: 'gap', 'row-gap': 'gap-y', 'column-gap': 'gap-x', left: 'left', top: 'top' };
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
    const name = WEIGHT_NAMES[value];

    return name ? `font-${name}` : `font-[${numberOf(value)}]`;
  }
  if (property === 'font-family') {
    return `font-[${value.replace(/"/g, "'").replace(/,\s*/g, ',').replace(/\s+/g, '_')}]`;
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

function nameFor(name: string | undefined, emit: Emit): string {
  const base = (name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^(\d)/, 'layer-$1') || FALLBACK_NAME;
  const seen = emit.names.get(base) ?? 0;
  emit.names.set(base, seen + 1);
  return seen ? `${base}-${seen + 1}` : base;
}

function classed(name: string | undefined, decls: Decl[], emit: Emit): string {
  if (emit.options.style === AddStyle.Tailwind) {
    return classAttribute(emit.options.file, decls.map(utilityOf).join(' '));
  }

  const unique = nameFor(name, emit);
  emit.rules.push({ name: unique, decls });
  return classAttribute(emit.options.file, unique);
}

type Named = (attribute: string) => string;

function gradientLines({ kind, attributes, stops }: SvgGradient, id: string, named: Named): string[] {
  const opening = [`id="${id}"`, ...attributes.map(([name, value]) => `${name}="${value}"`)].join(' ');
  const stopLines = stops.map(({ offset, colour, opacity }) => {
    const fade = opacity !== undefined && opacity < OPAQUE ? ` ${named('stop-opacity')}="${opacity}"` : '';
    return `  <stop offset="${offset}" ${named('stop-color')}="${colour}"${fade} />`;
  });

  return [`<${kind} ${opening}>`, ...stopLines, `</${kind}>`];
}

function svgOf({ name, decls, art }: VectorNode, emit: Emit, pad: string): string[] {
  const { width, height, path, fill, evenOdd, stroke }: SvgArt = art;
  const named = (attribute: string) => (isJsxFile(emit.options.file) ? SVG_JSX[attribute] : attribute);
  const gradient = typeof fill === 'string' ? null : fill;
  const id = gradient ? nameFor(`${name ?? FALLBACK_NAME} fill`, emit) : null;
  const defs = gradient && id ? [`${pad}${INDENT}<defs>`, ...gradientLines(gradient, id, named).map((line) => `${pad}${INDENT}${INDENT}${line}`), `${pad}${INDENT}</defs>`] : [];
  const paint = id ? `url(#${id})` : (fill as string);
  const rule = evenOdd ? ` ${named('fill-rule')}="evenodd"` : '';
  const dashed = stroke?.dash ? ` ${named('stroke-dasharray')}="${stroke.dash}"` : '';
  const outline = stroke ? ` stroke="${stroke.colour}" ${named('stroke-width')}="${round(stroke.width)}"${stroke.round ? ` ${named('stroke-linecap')}="round" ${named('stroke-linejoin')}="round"` : ''}${dashed}` : '';
  const attrs = classed(name, decls, emit);
  return [`${pad}<svg${attrs} viewBox="0 0 ${round(width)} ${round(height)}" fill="none">`, ...defs, `${pad}${INDENT}<path d="${path}" fill="${paint}"${rule}${outline} />`, `${pad}</svg>`];
}

function rendered(node: DesignNode, emit: Emit, depth: number): string[] {
  const pad = INDENT.repeat(depth);
  if (node.kind === NodeKind.Vector) {
    return svgOf(node, emit, pad);
  }
  if (node.kind === NodeKind.Text) {
    return [`${pad}<p${classed(node.name, node.decls, emit)}>${escaped(node.text)}</p>`];
  }

  const attrs = classed(node.name, node.decls, emit);
  const body = node.children.flatMap((child) => rendered(child, emit, depth + 1));
  return body.length ? [`${pad}<div${attrs}>`, ...body, `${pad}</div>`] : [`${pad}<div${attrs}></div>`];
}

const markerOf = (tool: DesignTool, rules: Rule[], sheetId: string | number | undefined) => `feega-${tool.toLowerCase()}-${idOf(sheetId) || rules[0].name}`;

const sheetOf = (tool: DesignTool, rules: Rule[], sheetId: string | number | undefined): SheetRule => ({
  marker: markerOf(tool, rules, sheetId),
  css: `/* ${markerOf(tool, rules, sheetId)} */\n${rules.map((r) => `.${r.name} {\n${r.decls.map(([p, v]) => `  ${p}: ${v};`).join('\n')}\n}`).join('\n')}\n`
});

export function designMarkup(roots: DesignNode[], options: PasteOptions, tool: DesignTool, sheetId?: string | number): DesignMarkup | null {
  const emit: Emit = { names: new Map(), rules: [], options };
  const lines = roots.flatMap((root) => rendered(root, emit, 0));
  if (!lines.length) {
    return null;
  }

  const markup = lines.join('\n');
  return emit.rules.length ? { markup, sheet: sheetOf(tool, emit.rules, sheetId) } : { markup };
}
