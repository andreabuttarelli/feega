import { pictureExtension } from './picture-kind';
import { numberOf } from '@feega/live-edit/known-values';
import type { FigmaEffect, FigmaFile, FigmaNode as Rest, FigmaPaint } from '@feega/figma-components/figma-file';
import type { Effect, FigmaMessage, FigmaNode, Guid, Matrix, NodePatch, Paint } from './clipboard';
import { networkPath } from './vector-network';

export const MAX_NODES = 40000;
export const MAX_DEPTH = 48;

export enum PasteFailure {
  TooBig = 'too-big',
  Empty = 'empty'
}

export type Picture = { ref: string; name: string; bytes?: Uint8Array };

export type PasteRead = { ok: true; file: FigmaFile; notes: string[]; pictures: Picture[] } | { ok: false; failure: PasteFailure };

enum Axis {
  Horizontal = 'HORIZONTAL',
  Vertical = 'VERTICAL'
}

const TYPES: Record<string, string> = {
  FRAME: 'FRAME',
  GROUP: 'GROUP',
  SECTION: 'SECTION',
  INSTANCE: 'INSTANCE',
  SYMBOL: 'COMPONENT',
  COMPONENT: 'COMPONENT',
  RECTANGLE: 'RECTANGLE',
  ROUNDED_RECTANGLE: 'RECTANGLE',
  ELLIPSE: 'ELLIPSE',
  TEXT: 'TEXT',
  VECTOR: 'VECTOR',
  LINE: 'LINE',
  STAR: 'STAR',
  REGULAR_POLYGON: 'REGULAR_POLYGON',
  BOOLEAN_OPERATION: 'BOOLEAN_OPERATION'
};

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
const PERCENT = 100;
const OPAQUE = 1;
const CENTRE = 0.5;
const HUGGING = new Set(['RESIZE_TO_FIT', 'RESIZE_TO_FIT_WITH_IMPLICIT_SIZE']);
const LIBRARY_PAGE = 'paste:components';
const PATH_SEPARATOR = '/';
const VARIANT_SEPARATOR = ',';
const PAIR_SEPARATOR = '=';
const IDENTITY: Matrix = { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 };
const HEX_DIGITS = 2;
const HASH_MAX_BYTES = 64;
const hexOf = (hash: unknown): string => (Array.isArray(hash) || hash instanceof Uint8Array) && hash.length > 0 && hash.length <= HASH_MAX_BYTES ? Array.from(hash as ArrayLike<number>, (byte) => (Number(byte) & 0xff).toString(16).padStart(HEX_DIGITS, '0')).join('') : '';
const TOO_DEEP_NOTE = 'Some layers were nested too deep and were left out.';
const LIBRARY_NOTE = 'Some components live in a library the paste does not carry: they are drawn as plain layers.';

const keyOf = (guid: Guid) => `${numberOf(guid.sessionID)}:${numberOf(guid.localID)}`;
const shown = (node: FigmaNode) => node.visible !== false;
const positive = (value: unknown) => (numberOf(value) > 0 ? numberOf(value) : undefined);
const weightOf = (style: string | undefined) => WEIGHTS.find(([pattern]) => pattern.test(style ?? ''))?.[1] ?? REGULAR;

type Scene = { byKey: Map<string, FigmaNode>; children: Map<string, FigmaNode[]>; blobs: Uint8Array[] };

type Scope = { trail: string[]; patches: Map<string, NodePatch[]> } | null;

type Budget = { pictures: Map<string, Picture>; blobs: Uint8Array[]; left: number; notes: Set<string>; over: boolean; components: NonNullable<FigmaFile['components']>; sets: NonNullable<FigmaFile['componentSets']> };

type Parent = { abs: Matrix; mode: string | undefined; box: Rest['absoluteBoundingBox']; setKey?: string };

const overrideKeyOf = (node: FigmaNode) => keyOf(node.overrideKey ?? node.guid);

function withPatch(node: FigmaNode, patch: NodePatch): FigmaNode {
  const { guidPath: _path, ...fields } = patch;

  return { ...node, ...fields, ...(patch.textData ? { textData: { ...node.textData, ...patch.textData } } : {}) };
}

const patched = (node: FigmaNode, scope: Scope) => (scope ? (scope.patches.get([...scope.trail, overrideKeyOf(node)].join(PATH_SEPARATOR)) ?? []).reduce(withPatch, node) : node);

function instanceScope(node: FigmaNode, scope: Scope): Scope {
  const trail = scope ? [...scope.trail, overrideKeyOf(node)] : [];
  const patches = new Map<string, NodePatch[]>();
  for (const patch of [...(node.derivedSymbolData ?? []), ...(node.symbolData?.symbolOverrides ?? [])]) {
    const key = [...trail, ...(patch.guidPath?.guids ?? []).map(keyOf)].join(PATH_SEPARATOR);
    patches.set(key, [...(patches.get(key) ?? []), patch]);
  }
  for (const [key, outer] of scope?.patches ?? []) {
    patches.set(key, [...(patches.get(key) ?? []), ...outer]);
  }

  return { trail, patches };
}

const times = (a: Matrix, b: Matrix): Matrix => ({
  m00: a.m00 * b.m00 + a.m01 * b.m10,
  m01: a.m00 * b.m01 + a.m01 * b.m11,
  m02: a.m00 * b.m02 + a.m01 * b.m12 + a.m02,
  m10: a.m10 * b.m00 + a.m11 * b.m10,
  m11: a.m10 * b.m01 + a.m11 * b.m11,
  m12: a.m10 * b.m02 + a.m11 * b.m12 + a.m12
});

const matrixOf = (raw: Matrix | undefined): Matrix => ({ m00: numberOf(raw?.m00 ?? 1), m01: numberOf(raw?.m01), m02: numberOf(raw?.m02), m10: numberOf(raw?.m10), m11: numberOf(raw?.m11 ?? 1), m12: numberOf(raw?.m12) });

function boxOf(abs: Matrix, width: number, height: number): NonNullable<Rest['absoluteBoundingBox']> {
  const corners = [[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) => ({ x: abs.m00 * x! + abs.m01 * y! + abs.m02, y: abs.m10 * x! + abs.m11 * y! + abs.m12 }));
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);

  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

function paintOf(paint: Paint, size: { x: number; y: number }, budget: Budget): FigmaPaint | null {
  const colour = paint.color && { r: numberOf(paint.color.r), g: numberOf(paint.color.g), b: numberOf(paint.color.b), a: numberOf(paint.color.a ?? OPAQUE) };
  const common = { type: String(paint.type), visible: paint.visible !== false, ...(paint.opacity !== undefined && { opacity: numberOf(paint.opacity) }) };
  if (paint.type === 'SOLID' && colour) {
    return { ...common, color: colour };
  }
  if (paint.type === 'IMAGE') {
    const ref = hexOf(paint.image?.hash);
    if (ref && !budget.pictures.has(ref)) {
      const bytes = paint.image?.dataBlob === undefined ? undefined : budget.blobs[paint.image.dataBlob];
      budget.pictures.set(ref, { ref, name: String(paint.image?.name ?? ref).slice(0, 200), ...(pictureExtension(bytes) && { bytes }) });
    }

    return { ...common, imageRef: ref };
  }
  if (!/^GRADIENT_(LINEAR|RADIAL)$/.test(paint.type) || !paint.transform || !paint.stops?.length) {
    return null;
  }
  const at = matrixOf(paint.transform);
  const det = at.m00 * at.m11 - at.m01 * at.m10;
  if (!det) {
    return null;
  }
  const back = (x: number, y: number) => ({ x: (at.m11 * (x - at.m02) - at.m01 * (y - at.m12)) / det, y: (-at.m10 * (x - at.m02) + at.m00 * (y - at.m12)) / det });
  void size;

  return { ...common, gradientHandlePositions: [back(0, CENTRE), back(1, CENTRE), back(0, 1)], gradientStops: paint.stops.map((stop) => ({ position: numberOf(stop.position), color: { r: numberOf(stop.color.r), g: numberOf(stop.color.g), b: numberOf(stop.color.b), a: numberOf(stop.color.a ?? OPAQUE) } })) };
}

const paintsOf = (paints: Paint[] | undefined, size: { x: number; y: number }, budget: Budget) => (paints ?? []).flatMap((paint) => paintOf(paint, size, budget) ?? []);

const effectOf = (effect: Effect): FigmaEffect[] =>
  effect.color ? [{ type: String(effect.type), visible: effect.visible !== false, color: { r: numberOf(effect.color.r), g: numberOf(effect.color.g), b: numberOf(effect.color.b), a: numberOf(effect.color.a ?? OPAQUE) }, offset: { x: numberOf(effect.offset?.x), y: numberOf(effect.offset?.y) }, radius: numberOf(effect.radius), spread: numberOf(effect.spread) }] : [];

const sizingOf = (value: string | undefined) => (value !== undefined && HUGGING.has(value) ? 'HUG' : 'FIXED');

function layoutOf(node: FigmaNode, parent: Parent): Partial<Rest> {
  const own = node.stackMode === Axis.Horizontal || node.stackMode === Axis.Vertical ? node.stackMode : undefined;
  const flow = parent.mode;
  const horizontalOwn = own === Axis.Horizontal ? sizingOf(node.stackPrimarySizing) : own ? sizingOf(node.stackCounterSizing) : undefined;
  const verticalOwn = own === Axis.Vertical ? sizingOf(node.stackPrimarySizing) : own ? sizingOf(node.stackCounterSizing) : undefined;
  const grows = numberOf(node.stackChildPrimaryGrow) > 0;
  const stretches = node.stackChildAlignSelf === 'STRETCH';
  const fillsH = flow === Axis.Horizontal ? grows : flow === Axis.Vertical ? stretches : false;
  const fillsV = flow === Axis.Vertical ? grows : flow === Axis.Horizontal ? stretches : false;
  const textHug = node.type === 'TEXT' && node.textAutoResize === 'WIDTH_AND_HEIGHT';
  const textHugV = node.type === 'TEXT' && node.textAutoResize === 'HEIGHT';
  const horizontal = fillsH ? 'FILL' : textHug ? 'HUG' : horizontalOwn;
  const vertical = fillsV ? 'FILL' : textHug || textHugV ? 'HUG' : verticalOwn;
  const layout: Partial<Rest> = {};
  if (own) {
    Object.assign(layout, {
      layoutMode: own,
      itemSpacing: numberOf(node.stackSpacing),
      paddingLeft: numberOf(node.stackHorizontalPadding ?? node.stackPadding),
      paddingTop: numberOf(node.stackVerticalPadding ?? node.stackPadding),
      paddingRight: numberOf(node.stackPaddingRight ?? node.stackHorizontalPadding ?? node.stackPadding),
      paddingBottom: numberOf(node.stackPaddingBottom ?? node.stackVerticalPadding ?? node.stackPadding),
      primaryAxisAlignItems: node.stackPrimaryAlignItems === 'SPACE_EVENLY' ? 'SPACE_BETWEEN' : (node.stackPrimaryAlignItems ?? 'MIN'),
      counterAxisAlignItems: node.stackCounterAlignItems ?? 'MIN',
      ...(node.stackWrap === 'WRAP' && { layoutWrap: 'WRAP' })
    });
  }

  return { ...layout, ...(horizontal && { layoutSizingHorizontal: horizontal }), ...(vertical && { layoutSizingVertical: vertical }) };
}

function textOf(node: FigmaNode): Partial<Rest> {
  const size = numberOf(node.fontSize);
  const height = node.lineHeight;
  const spacing = node.letterSpacing;
  const px = (value: { value: number; units: string } | undefined, percentOf: number) => (value ? (value.units === 'PIXELS' ? numberOf(value.value) : (numberOf(value.value) / PERCENT) * percentOf) : undefined);

  return {
    characters: String(node.textData?.characters ?? ''),
    style: {
      fontFamily: node.fontName?.family === undefined ? undefined : String(node.fontName.family),
      fontWeight: weightOf(node.fontName?.style),
      fontSize: size,
      ...(height && { lineHeightPx: height.units === 'RAW' ? numberOf(height.value) * size : px(height, size) }),
      ...(spacing && { letterSpacing: px(spacing, size) }),
      textAlignHorizontal: node.textAlignHorizontal ?? 'LEFT'
    }
  };
}

function networkOf(node: FigmaNode, scene: Scene): { path: string; rule: string } | null {
  const blob = node.vectorData?.vectorNetworkBlob;
  const normal = node.vectorData?.normalizedSize;
  const size = node.size ?? { x: 0, y: 0 };
  if (blob === undefined || !scene.blobs[blob] || !normal) {
    return null;
  }
  const outline = networkPath(scene.blobs[blob], { x: numberOf(normal.x) ? numberOf(size.x) / numberOf(normal.x) : 1, y: numberOf(normal.y) ? numberOf(size.y) / numberOf(normal.y) : 1 });

  return outline.path ? outline : null;
}

function ellipseOf(width: number, height: number): string {
  const [rx, ry] = [width / 2, height / 2];

  return `M${rx} 0A${rx} ${ry} 0 1 1 ${rx} ${height}A${rx} ${ry} 0 1 1 ${rx} 0Z`;
}

function drawingOf(node: FigmaNode, scene: Scene): Partial<Rest> {
  const size = { x: numberOf(node.size?.x), y: numberOf(node.size?.y) };
  if (node.type === 'ELLIPSE') {
    return { fillGeometry: [{ path: ellipseOf(size.x, size.y), windingRule: 'NONZERO' }] };
  }
  const network = ['VECTOR', 'LINE', 'STAR', 'REGULAR_POLYGON'].includes(String(node.type)) ? networkOf(node, scene) : null;
  if (!network) {
    return {};
  }
  const painted = (node.fillPaints ?? []).some((paint) => paint.visible !== false);
  const rule = network.rule === 'evenodd' ? 'EVENODD' : 'NONZERO';

  return { fillGeometry: painted ? [{ path: network.path, windingRule: rule }] : [], strokeGeometry: [{ path: network.path, windingRule: rule }], strokeCenterline: true };
}

function variantsOf(name: string): Record<string, { type: string; value: string }> | undefined {
  const pairs = name.split(VARIANT_SEPARATOR).map((part) => part.split(PAIR_SEPARATOR).map((piece) => piece.trim()));
  const valid = pairs.length > 0 && pairs.every((pair) => pair.length === 2 && pair[0] && pair[1]);

  return valid ? Object.fromEntries(pairs.map(([property, value]) => [property!, { type: 'VARIANT', value: value! }])) : undefined;
}

function convert(raw: FigmaNode, parent: Parent, scene: Scene, scope: Scope, budget: Budget, depth: number, expanding: string[], prefix: string): Rest | null {
  if (depth > MAX_DEPTH) {
    budget.notes.add(TOO_DEEP_NOTE);

    return null;
  }
  if (budget.left-- <= 0) {
    budget.over = true;

    return null;
  }
  const own = patched(raw, scope);
  const symbolKey = own.type === 'INSTANCE' && own.symbolData?.symbolID ? keyOf(own.symbolData.symbolID) : undefined;
  const symbol = symbolKey ? scene.byKey.get(symbolKey) : undefined;
  const node: FigmaNode = symbol ? { ...symbol, ...own } : own;
  const type = TYPES[String(node.type)];
  if (!type) {
    return null;
  }
  const size = { x: numberOf(node.size?.x), y: numberOf(node.size?.y) };
  const relative = matrixOf(node.transform);
  const abs = times(parent.abs, relative);
  const key = keyOf(raw.guid);
  const id = prefix ? `I${prefix};${key}` : key;
  const isGroup = node.type === 'FRAME' && node.isStateGroup === true;
  const restType = isGroup ? 'COMPONENT_SET' : type;
  const name = String(node.name ?? '');
  const out: Rest = {
    id,
    name,
    type: restType,
    ...(!shown(node) && { visible: false }),
    ...(node.opacity !== undefined && numberOf(node.opacity) < OPAQUE && { opacity: numberOf(node.opacity) }),
    size,
    relativeTransform: [[relative.m00, relative.m01, relative.m02], [relative.m10, relative.m11, relative.m12]],
    absoluteBoundingBox: boxOf(abs, size.x, size.y),
    fills: paintsOf(node.fillPaints, size, budget),
    strokes: paintsOf(node.strokePaints, size, budget),
    ...layoutOf(node, parent),
    ...(positive(node.strokeWeight) && { strokeWeight: positive(node.strokeWeight) }),
    ...(node.strokeAlign && { strokeAlign: node.strokeAlign }),
    ...(node.strokeCap && { strokeCap: node.strokeCap }),
    ...(positive(node.cornerRadius) && { cornerRadius: positive(node.cornerRadius) }),
    ...(node.effects?.length && { effects: node.effects.flatMap(effectOf) }),
    ...(type === 'TEXT' && textOf(node)),
    ...drawingOf(node, scene)
  };

  if (type === 'COMPONENT') {
    budget.components[id] = { name, ...(parent.setKey && { componentSetId: parent.setKey }) };
  }
  if (isGroup) {
    budget.sets[id] = { name };
    const orders = (node as FigmaNode & { stateGroupPropertyValueOrders?: { property: string; values: string[] }[] }).stateGroupPropertyValueOrders ?? [];
    out.componentPropertyDefinitions = Object.fromEntries(orders.map(({ property, values }) => [String(property), { type: 'VARIANT', defaultValue: String(values[0] ?? ''), variantOptions: values.map(String) }]));
  }
  if (type === 'INSTANCE' && symbolKey) {
    out.componentId = symbolKey;
    const variants = variantsOf(String(symbol?.name ?? ''));
    variants && (out.componentProperties = variants);
    !symbol && budget.notes.add(LIBRARY_NOTE);
  }
  if (type === 'TEXT') {
    return out;
  }
  const drawn = scene.children.get(key) ?? [];
  const expands = !drawn.length && symbol !== undefined && !expanding.includes(symbolKey!);
  const kids = expands ? (scene.children.get(keyOf(symbol.guid)) ?? []) : drawn;
  const within = expands ? instanceScope(own, scope) : scope;
  const here: Parent = { abs, mode: node.stackMode === Axis.Horizontal || node.stackMode === Axis.Vertical ? node.stackMode : undefined, box: out.absoluteBoundingBox, ...(isGroup && { setKey: id }) };
  const nested = expands ? [...expanding, symbolKey!] : expanding;
  const children = kids.flatMap((kid) => convert(kid, here, scene, within, budget, depth + 1, nested, expands ? (prefix ? `${prefix};${key}` : key) : prefix) ?? []);
  children.length && (out.children = children);

  return out;
}

function sceneOf(message: FigmaMessage): Scene {
  const children = new Map<string, FigmaNode[]>();
  for (const node of message.nodes) {
    if (!node.parentIndex) {
      continue;
    }
    const key = keyOf(node.parentIndex.guid);
    children.set(key, [...(children.get(key) ?? []), node]);
  }
  for (const list of children.values()) {
    list.sort((a, b) => ((a.parentIndex?.position ?? '') < (b.parentIndex?.position ?? '') ? -1 : 1));
  }

  return { byKey: new Map(message.nodes.map((node) => [keyOf(node.guid), node])), children, blobs: message.blobs };
}

export function restOfPaste(message: FigmaMessage): PasteRead {
  if (message.nodes.length > MAX_NODES) {
    return { ok: false, failure: PasteFailure.TooBig };
  }
  const scene = sceneOf(message);
  const budget: Budget = { pictures: new Map(), blobs: message.blobs, left: MAX_NODES, notes: new Set(), over: false, components: {}, sets: {} };
  const root: Parent = { abs: IDENTITY, mode: undefined, box: undefined };
  const pages = message.nodes.filter((node) => node.type === 'CANVAS' && !node.internalOnly);
  const holders = message.nodes.filter((node) => node.type === 'CANVAS' && node.internalOnly);
  const masters = holders.flatMap((holder) => (scene.children.get(keyOf(holder.guid)) ?? []).filter((child) => child.type === 'SYMBOL' || (child.type === 'FRAME' && child.isStateGroup === true)));
  const library: Rest[] = masters.length ? [{ id: LIBRARY_PAGE, name: 'Components', type: 'CANVAS', children: masters.flatMap((child) => convert(child, root, scene, null, budget, 0, [], '') ?? []) }] : [];
  const canvases: Rest[] = [...pages.map((page) => ({ id: keyOf(page.guid), name: String(page.name ?? 'Page'), type: 'CANVAS', children: (scene.children.get(keyOf(page.guid)) ?? []).flatMap((child) => convert(child, root, scene, null, budget, 0, [], '') ?? []) })), ...library];
  if (budget.over) {
    return { ok: false, failure: PasteFailure.TooBig };
  }
  if (!canvases.some((canvas) => canvas.children?.length)) {
    return { ok: false, failure: PasteFailure.Empty };
  }

  return { ok: true, file: { document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: canvases }, components: budget.components, componentSets: budget.sets }, notes: [...budget.notes], pictures: [...budget.pictures.values()] };
}
