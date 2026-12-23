import type { FigmaFile, FigmaNode, FigmaPropertyDefinition, VariableNames } from './figma-file';
import { imagePaints, imageRefOf, type ImageUrls } from './images';
import { camel, hexColour, pathData, slug } from './safe';
import { isStateName } from './states';
import { absoluteDecls, boxDecls, Layout, textDecls, vectorFill, type Frame, type StyleSources } from './style-decls';
import { NodeKind, PropKind, type BoxNode, type InstanceNode, type VectorNode, type DesignComponent, type DesignFile, type DesignNode, type PropDef, type Variant } from './tree';

const PROP_KIND: Record<string, PropKind> = { VARIANT: PropKind.Variant, BOOLEAN: PropKind.Boolean, TEXT: PropKind.Text, INSTANCE_SWAP: PropKind.Swap };
const VARIANT_SEPARATOR = ',';
const PAIR_SEPARATOR = '=';
const STATE_KEY = 'state';
const COMPONENT = 'COMPONENT';
const COMPONENT_SET = 'COMPONENT_SET';
const INSTANCE = 'INSTANCE';
const VECTOR_TYPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'REGULAR_POLYGON', 'ELLIPSE']);
const DEFAULT_ICON_SIZE = 24;
const CURRENT_COLOUR = 'currentColor';

type Context = {
  sources: StyleSources;
  keys: Map<string, string>;
  warnings: string[];
  names: Set<string>;
  known: Set<string>;
};

const option = (value: string) => slug(value, 'default');

const asLayout = (node: FigmaNode): Layout | null => (node.layoutMode === Layout.Row || node.layoutMode === Layout.Column || node.layoutMode === Layout.Grid ? node.layoutMode : null);

function walk(node: FigmaNode, visit: (node: FigmaNode, insideSet: boolean) => void, insideSet = false) {
  visit(node, insideSet);
  for (const child of node.children ?? []) {
    walk(child, visit, insideSet || node.type === COMPONENT_SET);
  }
}

function propsOf(definitions: Record<string, FigmaPropertyDefinition>, keys: Map<string, string>): PropDef[] {
  const used = new Set<string>();

  return Object.entries(definitions).flatMap(([label, definition]) => {
    const kind = PROP_KIND[definition.type];
    if (!kind) {
      return [];
    }
    const base = camel(label, kind === PropKind.Variant ? 'variant' : 'prop');
    let key = base;
    for (let n = 2; used.has(key); n++) {
      key = `${base}${n}`;
    }
    used.add(key);
    keys.set(label, key);
    const options = (definition.variantOptions ?? []).map(option);
    const fallback = kind === PropKind.Boolean ? definition.defaultValue === true : kind === PropKind.Variant ? option(String(definition.defaultValue ?? '')) : String(definition.defaultValue ?? '');

    return [{ key, label: label.replace(/#.*$/, '').trim(), kind, options, fallback }];
  });
}

function parseVariantName(name: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const part of name.split(VARIANT_SEPARATOR)) {
    const at = part.indexOf(PAIR_SEPARATOR);
    if (at < 1) {
      continue;
    }
    values[camel(part.slice(0, at), 'variant')] = option(part.slice(at + 1));
  }

  return values;
}

function convert(node: FigmaNode, parent: Frame, context: Context): DesignNode | null {
  const refs = node.componentPropertyReferences ?? {};
  const shownBy = refs.visible ? context.keys.get(refs.visible) : undefined;
  if (node.visible === false && !shownBy) {
    return null;
  }
  const name = node.name;
  const placed = [...absoluteDecls(node, parent)];

  if (node.type === 'TEXT') {
    const textBy = refs.characters ? context.keys.get(refs.characters) : undefined;

    return { kind: NodeKind.Text, name, shownBy, textBy, text: node.characters ?? '', decls: [...placed, ...textDecls(node, parent, context.sources)] };
  }
  const vector = VECTOR_TYPES.has(node.type) ? vectorOf(node, placed, shownBy, context) : null;
  if (vector) {
    return vector;
  }
  if (node.type === INSTANCE && refs.mainComponent) {
    const prop = context.keys.get(refs.mainComponent);
    if (prop) {
      return { kind: NodeKind.Slot, name, shownBy, prop };
    }
  }
  if (node.type === INSTANCE && node.componentId && context.names.has(node.componentId)) {
    return { kind: NodeKind.Instance, name, shownBy, componentId: setOf(node.componentId, context), ...instanceProps(node, context), decls: [...placed, ...boxDecls(node, parent, context.sources).filter(([property]) => property === 'flex' || property === 'align-self')] };
  }

  return box(node, parent, context, placed, shownBy);
}

function vectorOf(node: FigmaNode, placed: BoxNode['decls'], shownBy: string | undefined, context: Context): VectorNode | null {
  const paths = (node.fillGeometry ?? []).flatMap(({ path, windingRule }) => {
    const d = pathData(path);

    return d ? [{ d, evenOdd: windingRule === 'EVENODD' }] : [];
  });
  if (paths.length === 0) {
    context.warnings.push(`"${node.name}" is a vector without readable geometry, request the file with geometry=paths`);

    return null;
  }
  const box = node.absoluteBoundingBox;
  const size = (value: number | undefined) => (value && Number.isFinite(value) ? Math.round(value * 100) / 100 : DEFAULT_ICON_SIZE);
  const fill = hexColour(vectorFill(node) ?? '') ?? CURRENT_COLOUR;

  return { kind: NodeKind.Vector, name: node.name, shownBy, decls: placed, width: size(box?.width), height: size(box?.height), fill, paths };
}

function setOf(id: string, context: Context): string {
  return context.sources.file.components?.[id]?.componentSetId ?? id;
}

function instanceProps(node: FigmaNode, context: Context): Pick<InstanceNode, 'props' | 'swaps'> {
  const props: InstanceNode['props'] = {};
  const swaps: InstanceNode['swaps'] = {};
  for (const [label, { type, value }] of Object.entries(node.componentProperties ?? {})) {
    const key = camel(label, 'prop');
    if (type === 'VARIANT' && typeof value === 'string' && key === STATE_KEY && isStateName(option(value))) {
      continue;
    }
    if (type !== 'INSTANCE_SWAP') {
      props[key] = typeof value === 'string' && type === 'VARIANT' ? option(value) : value;
      continue;
    }
    if (typeof value === 'string' && context.names.has(value)) {
      swaps[key] = setOf(value, context);
    }
  }

  return { props, swaps };
}

function box(node: FigmaNode, parent: Frame, context: Context, placed: BoxNode['decls'], shownBy?: string): BoxNode {
  const layout = asLayout(node);
  if (!layout && node.children?.length) {
    context.warnings.push(`"${node.name}" has no auto layout, children are positioned absolutely`);
  }
  if (node.type === 'FRAME' && !node.componentId && looksDetached(node, context)) {
    context.warnings.push(`"${node.name}" looks like a detached component instance`);
  }
  if (imagePaints(node.fills).some((paint) => !context.sources.images[imageRefOf(paint) ?? ''])) {
    context.warnings.push(`"${node.name}" has an image fill, not imported: images need the Figma connection to download`);
  }
  const frame: Frame = { layout, box: node.absoluteBoundingBox };
  const children = (node.children ?? []).flatMap((child) => convert(child, frame, context) ?? []);

  return { kind: NodeKind.Box, name: node.name, shownBy, decls: [...placed, ...boxDecls(node, parent, context.sources)], children };
}

function looksDetached(node: FigmaNode, context: Context): boolean {
  return context.known.has(node.name.toLowerCase());
}

function rootOf(node: FigmaNode, context: Context): BoxNode {
  const frame: Frame = { layout: null };

  return box(node, frame, context, []);
}

function standalone(node: FigmaNode, base: Omit<Context, 'keys' | 'warnings'>, description: string): DesignComponent {
  const keys = new Map<string, string>();
  const props = propsOf(node.componentPropertyDefinitions ?? {}, keys);
  const context: Context = { ...base, keys, warnings: [] };

  return { id: node.id, name: node.name, description, props, variants: [{ values: {}, root: rootOf(node, context) }], warnings: context.warnings };
}

function fromSet(set: FigmaNode, members: FigmaNode[], base: Omit<Context, 'keys' | 'warnings'>, description: string): DesignComponent {
  const keys = new Map<string, string>();
  const props = propsOf(set.componentPropertyDefinitions ?? {}, keys);
  const context: Context = { ...base, keys, warnings: [] };
  const axes = new Map(props.filter((prop) => prop.kind === PropKind.Variant).map((prop) => [prop.key, prop]));
  const seen = new Set<string>();
  const variants: Variant[] = [];

  for (const member of members) {
    const parsed = parseVariantName(member.name);
    const values: Record<string, string> = {};
    for (const [key, axis] of axes) {
      values[key] = parsed[key] ?? String(axis.fallback);
      if (parsed[key] === undefined) {
        context.warnings.push(`variant "${member.name}" does not set ${axis.label}, using ${axis.fallback}`);
      }
      if (!axis.options.includes(values[key]!)) {
        axis.options.push(values[key]!);
      }
    }
    for (const key of Object.keys(parsed).filter((key) => !axes.has(key))) {
      context.warnings.push(`variant "${member.name}" names an axis "${key}" the set does not define`);
    }
    const identity = JSON.stringify(values);
    if (seen.has(identity)) {
      context.warnings.push(`variant "${member.name}" repeats an earlier combination, dropped`);
      continue;
    }
    seen.add(identity);
    variants.push({ values, root: rootOf(member, context) });
  }

  const defaults = JSON.stringify(Object.fromEntries([...axes].map(([key, axis]) => [key, String(axis.fallback)])));
  variants.sort((a, b) => Number(JSON.stringify(b.values) === defaults) - Number(JSON.stringify(a.values) === defaults));

  return { id: set.id, name: set.name, description, props, variants, warnings: context.warnings };
}

function baseOf(file: FigmaFile, variables: VariableNames, images: ImageUrls): Omit<Context, 'keys' | 'warnings'> {
  const sources: StyleSources = { file, variables, images };
  const names = new Set(Object.keys(file.components ?? {}));
  const known = new Set<string>();
  walk(file.document, (node, insideSet) => {
    if (node.type === COMPONENT_SET || (node.type === COMPONENT && !insideSet)) {
      known.add(node.name.toLowerCase());
    }
  });

  return { sources, names, known };
}

export function readFrame(file: FigmaFile, node: FigmaNode, variables: VariableNames = {}, images: ImageUrls = {}): { root: BoxNode; warnings: string[] } {
  const context: Context = { ...baseOf(file, variables, images), keys: new Map(), warnings: [] };

  return { root: rootOf(node, context), warnings: context.warnings };
}

export function readFigmaFile(file: FigmaFile, variables: VariableNames = {}, images: ImageUrls = {}): DesignFile {
  const components: DesignComponent[] = [];
  const base = baseOf(file, variables, images);

  walk(file.document, (node, insideSet) => {
    const description = (file.componentSets?.[node.id] ?? file.components?.[node.id])?.description ?? '';
    if (node.type === COMPONENT_SET) {
      const members = (node.children ?? []).filter((child) => child.type === COMPONENT);
      components.push(fromSet(node, members, base, description));
    }
    if (node.type === COMPONENT && !insideSet) {
      components.push(standalone(node, base, description));
    }
  });

  return { components, warnings: components.flatMap((component) => component.warnings.map((warning) => `${component.name}: ${warning}`)) };
}
