import type { FigmaFile, FigmaNode } from './figma-file';
import { BUTTON_LABEL, studioFile } from './fixtures-studio';
import { solveLayout, type TextMeasure } from './fixtures-layout';
import { solid } from './fixtures';

const BLUE = '#1d4ed8';
const ORANGE = '#ea580c';
const PAPER = '#faf7f2';
const SAND = '#ece6da';
const INK = '#1c1917';
const MUTED = '#78716c';
const WHITE = '#ffffff';
const HERO_IMAGE = 'heroimg01';
const LOST_IMAGE = 'lostimage99';

export const SCREEN_IMAGES = { [HERO_IMAGE]: '/figma/heroimg01.png' };

type Size = 'fill' | 'hug' | number;

type Box = { w?: Size; h?: Size; gap?: number; pad?: number | [number, number]; main?: string; cross?: string; fill?: string; stroke?: string; radius?: number; cols?: number; at?: [number, number]; extra?: Partial<FigmaNode> };

const sizing = (size: Size) => (size === 'fill' ? 'FILL' : size === 'hug' ? 'HUG' : 'FIXED');

const paddingOf = (pad: Box['pad']): Partial<FigmaNode> => {
  const [y, x] = Array.isArray(pad) ? pad : [pad ?? 0, pad ?? 0];

  return { paddingTop: y, paddingBottom: y, paddingLeft: x, paddingRight: x };
};

const fixedBox = (box: Box): Partial<FigmaNode> => {
  const w = typeof box.w === 'number' ? box.w : 0;
  const h = typeof box.h === 'number' ? box.h : 0;
  const [x, y] = box.at ?? [0, 0];

  return typeof box.w === 'number' || typeof box.h === 'number' || box.at ? { absoluteBoundingBox: { x, y, width: w, height: h } } : {};
};

function frameOf(id: string, name: string, mode: 'HORIZONTAL' | 'VERTICAL' | 'GRID' | 'NONE', box: Box, children: FigmaNode[]): FigmaNode {
  const grid = mode === 'GRID' ? { gridColumnCount: box.cols ?? 1, gridColumnGap: box.gap ?? 0, gridRowGap: box.gap ?? 0 } : {};
  const flow = mode === 'NONE' ? {} : { layoutMode: mode, itemSpacing: box.gap ?? 0, primaryAxisAlignItems: box.main ?? 'MIN', counterAxisAlignItems: box.cross ?? 'MIN', ...paddingOf(box.pad) };

  return {
    id,
    name,
    type: 'FRAME',
    ...flow,
    ...grid,
    layoutSizingHorizontal: sizing(box.w ?? 'hug'),
    layoutSizingVertical: sizing(box.h ?? 'hug'),
    ...(box.fill && { fills: [solid(box.fill)] }),
    ...(box.stroke && { strokes: [solid(box.stroke)], strokeWeight: 1 }),
    ...(box.radius && { cornerRadius: box.radius }),
    ...fixedBox(box),
    ...box.extra,
    children
  };
}

const row = (id: string, name: string, box: Box, ...children: FigmaNode[]) => frameOf(id, name, 'HORIZONTAL', box, children);
const col = (id: string, name: string, box: Box, ...children: FigmaNode[]) => frameOf(id, name, 'VERTICAL', box, children);
const grid = (id: string, name: string, box: Box, ...children: FigmaNode[]) => frameOf(id, name, 'GRID', box, children);
const free = (id: string, name: string, box: Box, ...children: FigmaNode[]) => frameOf(id, name, 'NONE', box, children);

type Words = { size?: number; weight?: number; color?: string; w?: Size; align?: string; upper?: boolean; tracking?: number; extra?: Partial<FigmaNode> };

function words(id: string, characters: string, { size = 16, weight = 400, color = INK, w = 'hug', align, upper, tracking, extra }: Words = {}): FigmaNode {
  return {
    id,
    name: characters,
    type: 'TEXT',
    characters,
    fills: [solid(color)],
    style: { fontFamily: 'Inter', fontWeight: weight, fontSize: size, lineHeightPx: Math.round(size * 1.4), ...(align && { textAlignHorizontal: align }), ...(upper && { textCase: 'UPPER' }), ...(tracking && { letterSpacing: tracking }) },
    layoutSizingHorizontal: sizing(w),
    layoutSizingVertical: 'HUG',
    ...(typeof w === 'number' && { absoluteBoundingBox: { x: 0, y: 0, width: w, height: 0 } }),
    ...extra
  };
}

type Lookup = (set: string) => FigmaNode;

function instance(lookup: Lookup, id: string, set: string, pick: Record<string, string>, extra: Partial<FigmaNode> = {}, label?: string): FigmaNode {
  const source = lookup(set);
  const axes = Object.entries(pick).map(([axis, option]) => `${axis}=${option}`).join(', ');
  const variant = source.type === 'COMPONENT_SET' ? source.children!.find((child) => child.name === axes)! : source;
  const copy = structuredClone(variant);
  const renamed = (node: FigmaNode): FigmaNode => ({ ...node, id: `${id};${node.id}`, children: node.children?.map(renamed) });
  const kids = (copy.children ?? []).map(renamed);
  const text = kids.find((child) => child.type === 'TEXT');
  label && text && (text.characters = label) && (text.name = label);
  const props = Object.fromEntries(Object.entries(pick).map(([axis, option]) => [axis, { type: 'VARIANT', value: option }]));
  const properties = label && source.componentPropertyDefinitions?.[BUTTON_LABEL] ? { ...props, [BUTTON_LABEL]: { type: 'TEXT', value: label } } : props;
  const { componentPropertyDefinitions: _definitions, ...rest } = copy;

  return { ...rest, id, name: set, type: 'INSTANCE', componentId: variant.id, componentProperties: properties, ...extra, children: kids };
}

const IMAGE_FILL = (ref: string) => ({ type: 'IMAGE', imageRef: ref });

const NAV_LINKS = ['Product', 'Pricing', 'Docs'];

function header(id: string, lookup: Lookup, phone: boolean): FigmaNode {
  const nav = phone ? [] : [row(`${id}n`, 'Nav', { gap: 28, cross: 'CENTER' }, ...NAV_LINKS.map((link, at) => words(`${id}n${at}`, link, { size: 15, weight: 500 })))];
  const menu = phone ? [row(`${id}m`, 'Menu button', { pad: [8, 12], radius: 8, fill: SAND, cross: 'CENTER' }, words(`${id}m1`, 'Menu', { size: 14, weight: 600 }))] : [];

  return row(`${id}`, 'Header', { w: 'fill', pad: phone ? [16, 20] : [20, 48], main: 'SPACE_BETWEEN', cross: 'CENTER', fill: PAPER, stroke: SAND }, words(`${id}l`, 'northwind', { size: 20, weight: 700, color: BLUE }), ...nav, ...menu, instance(lookup, `${id}b`, 'Button', { Kind: 'Primary', Size: 'Medium' }, {}, 'Sign up'));
}

function footer(id: string, phone: boolean): FigmaNode {
  const direction = phone ? col : row;

  return direction(id, 'Footer', { w: 'fill', pad: phone ? [28, 20] : [32, 48], gap: phone ? 12 : 0, main: 'SPACE_BETWEEN', cross: phone ? 'MIN' : 'CENTER', fill: INK }, words(`${id}a`, '© 2026 northwind', { size: 14, color: '#d6d3d1' }), words(`${id}b`, 'Made for teams that ship', { size: 14, color: '#a8a29e' }));
}

function home(lookup: Lookup, phone: boolean): FigmaNode {
  const side = phone ? 20 : 48;
  const hero = col('hr', 'Hero', { w: 'fill', pad: phone ? [48, side] : [96, side], gap: phone ? 16 : 24, cross: 'CENTER', fill: SAND },
    instance(lookup, 'hrb', 'Badge', { Tone: 'Orange' }),
    words('hrt', 'Design in your codebase', { size: phone ? 36 : 64, weight: 700, w: phone ? 'fill' : 820, align: 'CENTER' }),
    words('hrs', 'Select an element in the running app, edit it, and the change lands in the source.', { size: phone ? 16 : 20, color: MUTED, w: phone ? 'fill' : 640, align: 'CENTER' }),
    (phone ? col : row)('hrc', 'Actions', { gap: 12, cross: 'CENTER', w: phone ? 'fill' : 'hug' }, instance(lookup, 'hrc1', 'Button', { Kind: 'Primary', Size: 'Large' }, phone ? { layoutSizingHorizontal: 'FILL' } : {}, 'Get started'), instance(lookup, 'hrc2', 'Button', { Kind: 'Quiet', Size: 'Large' }, phone ? { layoutSizingHorizontal: 'FILL' } : {}, 'Read the docs')),
    free('hri', 'Hero image', { w: phone ? 'fill' : 960, h: phone ? 220 : 420, radius: 20, extra: { fills: [IMAGE_FILL(HERO_IMAGE)] } }));
  const features = col('ft', 'Features', { w: 'fill', pad: phone ? [40, side] : [72, side], gap: 32 },
    words('ftt', 'Everything in one place', { size: phone ? 28 : 36, weight: 700 }),
    grid('ftg', 'Cards', { w: 'fill', gap: 24, cols: phone ? 1 : 3 }, ...[1, 2, 3].map((at) => instance(lookup, `ftg${at}`, 'Card', {}, { layoutSizingHorizontal: 'FILL' }))));

  return col(phone ? 'homephone' : 'home', phone ? 'Home / Phone' : 'Home / Desktop', { w: phone ? 390 : 1440, h: 'hug', fill: WHITE }, header('hd', lookup, phone), hero, features, footer('fo', phone));
}

function pricing(lookup: Lookup): FigmaNode {
  const plans = row('pl', 'Plans', { w: 'fill', gap: 24 }, ...[1, 2, 3].map((at) => instance(lookup, `pl${at}`, 'Price card', {}, { layoutSizingHorizontal: 'FILL' })));
  const faq = col('fq', 'Questions', { w: 'fill', gap: 14 }, ...['Can I change plans later?', 'Is there a free trial?', 'Do viewers pay?'].map((question, at) => row(`fq${at}`, 'Question', { gap: 12, cross: 'CENTER' }, instance(lookup, `fq${at}c`, 'Checkbox', { Checked: at === 0 ? 'On' : 'Off' }), words(`fq${at}t`, question, { size: 16, weight: 500 }))));

  return col('pricing', 'Pricing', { w: 1440, h: 'hug', fill: WHITE },
    instance(lookup, 'pn', 'Nav bar', {}, { layoutSizingHorizontal: 'FILL' }),
    col('pt', 'Intro', { w: 'fill', pad: [72, 48], gap: 12, cross: 'CENTER' }, words('pt1', 'Simple pricing', { size: 48, weight: 700 }), words('pt2', 'Only developer seats pay. Editors and viewers are free.', { size: 18, color: MUTED })),
    col('pp', 'Plans section', { w: 'fill', pad: [0, 48], gap: 40 }, plans, instance(lookup, 'pa', 'Alert', { Tone: 'Info' }, { layoutSizingHorizontal: 'FILL' }), faq),
    footer('pf', false));
}

function signIn(lookup: Lookup): FigmaNode {
  const form = col('sf', 'Form', { w: 420, pad: 32, gap: 16, fill: WHITE, stroke: SAND, radius: 16, extra: { effects: [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.08 }, offset: { x: 0, y: 8 }, radius: 24, spread: 0 }] } },
    words('sf1', 'Sign in', { size: 28, weight: 700 }),
    words('sf2', 'Welcome back to northwind.', { size: 15, color: MUTED }),
    instance(lookup, 'sf3', 'Input', { State: 'Default' }, { layoutSizingHorizontal: 'FILL' }),
    instance(lookup, 'sf4', 'Input', { State: 'Focus' }, { layoutSizingHorizontal: 'FILL' }),
    row('sf5', 'Remember', { gap: 10, cross: 'CENTER' }, instance(lookup, 'sf5c', 'Checkbox', { Checked: 'On' }), words('sf5t', 'Remember me', { size: 15 })),
    instance(lookup, 'sf6', 'Button', { Kind: 'Primary', Size: 'Large' }, { layoutSizingHorizontal: 'FILL' }, 'Continue'));

  return col('signin', 'Sign in', { w: 1440, h: 800, main: 'CENTER', cross: 'CENTER', fill: PAPER }, form);
}

function messy(lookup: Lookup): FigmaNode {
  const card = col('m1', 'Frame 12', { pad: 20, gap: 8, fill: WHITE, radius: 16, at: [80, 60], extra: { effects: [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.2 }, offset: { x: 0, y: 6 }, radius: 16, spread: 0 }] } },
    words('m1a', 'Messy </style><script>alert(1)</script> {@html x}', { size: 18, weight: 700 }),
    words('m1b', 'Quote " and \' and `tick` ${y}', { size: 15 }),
    row('m1c', 'Group 4', { gap: 8 }, words('m1c1', 'Un', { size: 12, upper: true, tracking: 2, weight: 600 }), words('m1c2', 'Due', { size: 12, upper: true, tracking: 2, weight: 600 })));
  const detached = row('m2', 'Button', { pad: [10, 16], fill: BLUE, radius: 8, at: [80, 300], cross: 'CENTER' }, words('m2a', 'Detached', { size: 14, weight: 600, color: WHITE }));
  const hidden = { ...words('m3', 'Hidden note', { size: 14 }), visible: false, absoluteBoundingBox: { x: 80, y: 360, width: 100, height: 20 } };
  const banner = free('m4', 'Banner', { w: 600, h: 160, radius: 20, at: [500, 60], extra: { opacity: 0.9, fills: [{ type: 'GRADIENT_LINEAR', gradientHandlePositions: [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }, { x: 0, y: 1 }], gradientStops: [{ position: 0, color: { r: 0.11, g: 0.31, b: 0.85, a: 1 } }, { position: 1, color: { r: 0.92, g: 0.35, b: 0.05, a: 1 } }] }] } },
    { id: 'm4a', name: 'Star', type: 'VECTOR', fillGeometry: [{ path: 'M24 2L30 18L47 18L33 28L38 45L24 35L10 45L15 28L1 18L18 18Z', windingRule: 'NONZERO' }], fills: [solid(WHITE)], absoluteBoundingBox: { x: 20, y: 20, width: 48, height: 48 } });
  const lost = free('m5', 'Photo', { w: 300, h: 200, radius: 12, at: [500, 260], extra: { fills: [IMAGE_FILL(LOST_IMAGE)] } });
  const found = free('m6', 'Photo', { w: 280, h: 200, radius: 12, at: [820, 260], extra: { fills: [IMAGE_FILL(HERO_IMAGE)] } });
  const chip = { ...row('m7', 'Library chip', { pad: [6, 12], fill: SAND, radius: 999, at: [80, 400], cross: 'CENTER' }, words('m7a', 'From a library', { size: 13, weight: 500 })), type: 'INSTANCE', componentId: '99:99' };
  const badge = instance(lookup, 'm8', 'Badge', { Tone: 'Blue' }, { absoluteBoundingBox: { x: 80, y: 480, width: 60, height: 26 }, layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'FIXED' });

  return free('messy', 'Landing (messy)', { w: 1200, h: 800, fill: PAPER }, card, detached, hidden, banner, lost, found, chip, badge);
}

export const SCREEN_NAMES = ['Home', 'Pricing', 'Sign in', 'Landing (messy)'];

export function studioScreens(measure: TextMeasure): FigmaFile {
  const base = studioFile();
  const parts = base.document.children![0]!.children!;
  const lookup: Lookup = (set) => parts.find((part) => part.name === set)!;
  const frames = [
    { node: home(lookup, false), width: 1440 },
    { node: home(lookup, true), width: 390 },
    { node: pricing(lookup), width: 1440 },
    { node: signIn(lookup), width: 1440 },
    { node: messy(lookup), width: 1200 }
  ];
  let gap = 0;
  const laid = frames.map(({ node, width }) => {
    solveLayout(node, width, measure);
    const moved = shift(node, gap);
    gap += width + 200;

    return moved;
  });

  return { ...base, document: { ...base.document, children: [...base.document.children!, { id: '0:2', name: 'Screens', type: 'CANVAS', children: laid }] } };
}

function shift(node: FigmaNode, dx: number): FigmaNode {
  const box = node.absoluteBoundingBox!;

  return { ...node, absoluteBoundingBox: { ...box, x: box.x + dx }, children: node.children?.map((child) => shift(child, dx)) };
}
