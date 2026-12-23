import type { FigmaFile, FigmaNode, FigmaPropertyDefinition, VariableNames } from './figma-file';
import { drawingOf } from './drawing';
import { imagePaints, imageRefOf, type ImageUrls } from './images';
import { OverrideKind, claimKey, overridesOf, valueAt, type Override, type Overrides } from './overrides';
import { camel, slug } from './safe';
import { isStateName } from './states';
import { strokeSignature } from './stroke-decls';
import { runsOf, type TextRun } from './text-runs';
import { absoluteDecls, boxDecls, ownSize, Layout, textDecls, type Frame, type StyleSources } from './style-decls';
import { NodeKind, PropKind, type Decl, type Value, type BoxNode, type InstanceNode, type VectorNode, type DesignComponent, type DesignFile, type DesignNode, type PropDef, type Variant } from './tree';

const PROP_KIND: Record<string, PropKind> = { VARIANT: PropKind.Variant, BOOLEAN: PropKind.Boolean, TEXT: PropKind.Text, INSTANCE_SWAP: PropKind.Swap };
const VARIANT_SEPARATOR = ',';
const PAIR_SEPARATOR = '=';
const STATE_KEY = 'state';
const COMPONENT = 'COMPONENT';
const COMPONENT_SET = 'COMPONENT_SET';
const INSTANCE = 'INSTANCE';
const VECTOR_TYPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'REGULAR_POLYGON', 'ELLIPSE']);
const DEFAULT_ICON_SIZE = 24;
const HAIRLINE = 0.1;
const CURRENT_COLOUR = 'currentColor';

type Context = {
  sources: StyleSources;
  keys: Map<string, string>;
  warnings: string[];
  names: Set<string>;
  known: Set<string>;
  overrides: Overrides;
  keepHidden: boolean;
  claims: Map<string, string>;
  trail: number[];
};

const option = (value: string) => slug(value, 'default');

const asLayout = (node: FigmaNode): Layout | null => (node.layoutMode === Layout.Row || node.layoutMode === Layout.Column || node.layoutMode === Layout.Grid ? node.layoutMode : null);

function walk(node: FigmaNode, visit: (node: FigmaNode, insideSet: boolean) => void, insideSet = false) {
  visit(node, insideSet);
  for (const child of node.children ?? []) {
    walk(child, visit, insideSet || node.type === COMPONENT_SET);
  }
}

const SHARED_PAGE = 'Shared library components';
const SHARED_MIN_USES = 2;
const sharedFiles = new WeakMap<FigmaFile, FigmaFile>();

function withSharedMasters(file: FigmaFile): FigmaFile {
  const cached = sharedFiles.get(file);
  if (cached) {
    return cached;
  }
  const held = new Set<string>();
  const uses = new Map<string, FigmaNode[]>();
  walk(file.document, (node) => {
    node.type === COMPONENT && held.add(node.id);
    node.type === INSTANCE && node.componentId && uses.set(node.componentId, [...(uses.get(node.componentId) ?? []), node]);
  });
  const shared = [...uses].filter(([id, nodes]) => !held.has(id) && nodes.length >= SHARED_MIN_USES);
  const result = shared.length === 0 ? file : sharedMastersAdded(file, shared);
  sharedFiles.set(file, result);

  return result;
}

function sharedMastersAdded(file: FigmaFile, shared: [string, FigmaNode[]][]): FigmaFile {
  const components = { ...file.components };
  const masters = shared.map(([id, [first]]): FigmaNode => {
    const meta = components[id];
    const group = meta?.componentSetId ? file.componentSets?.[meta.componentSetId] : undefined;
    components[id] = { ...(meta ?? { name: first!.name }), componentSetId: undefined };

    return { ...first!, type: COMPONENT, id, name: group?.name ?? meta?.name ?? first!.name, componentId: undefined };
  });

  return { ...file, components, document: { ...file.document, children: [...(file.document.children ?? []), { id: `${SHARED_PAGE}`, name: SHARED_PAGE, type: 'CANVAS', children: masters }] } };
}

const masterIndexes = new WeakMap<FigmaFile, Map<string, FigmaNode>>();

function masterOf(file: FigmaFile, id: string): FigmaNode | undefined {
  const known = masterIndexes.get(file);
  if (known) {
    return known.get(id);
  }
  const index = new Map<string, FigmaNode>();
  walk(file.document, (node) => node.type === COMPONENT && index.set(node.id, node));
  masterIndexes.set(file, index);

  return index.get(id);
}

function repaintsStroke(instance: FigmaNode, file: FigmaFile): boolean {
  const master = masterOf(file, instance.componentId!);

  return master !== undefined && strokeSignature(master) !== strokeSignature(instance);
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

function overrideProps(id: string, base: Omit<Context, 'keys' | 'warnings' | 'claims' | 'trail'>, claims: Map<string, string>): PropDef[] {
  return (base.overrides.get(id) ?? []).map((override): PropDef => {
    claims.set(claimKey(override.kind, override.path), override.key);
    const fallback = override.kind === OverrideKind.Image ? (base.sources.images[String(override.fallback)] ?? '') : override.fallback;

    return { key: override.key, label: override.label, kind: override.kind === OverrideKind.Visible ? PropKind.Boolean : PropKind.Text, options: [], fallback };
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

const HIDDEN: BoxNode['decls'][number] = ['display', { literal: 'none' }];

function hiddenCopy(node: FigmaNode, parent: Frame, context: Context): DesignNode | null {
  const shown = convert({ ...node, visible: true }, parent, context);

  return shown && 'decls' in shown ? { ...shown, decls: [...shown.decls, HIDDEN] } : shown;
}

const literal = (value: string): Value => ({ literal: value });
const SPACE_EM = 0.25;
const DEFAULT_SIZE = 14;

function lineOf(name: string, placed: Decl[], children: DesignNode[]): BoxNode {
  return { kind: NodeKind.Box, name, decls: [...placed, ['display', literal('flex')], ['align-items', literal('baseline')]], children };
}

function runNode(name: string, run: TextRun, parent: Frame, context: Context): DesignNode {
  const size = run.style.style?.fontSize ?? DEFAULT_SIZE;
  const [before, after] = [run.text.length - run.text.trimStart().length, run.text.length - run.text.trimEnd().length].map((spaces) => `${Math.round(spaces * SPACE_EM * size * 100) / 100}px`);
  const gaps: Decl[] = [...(before !== '0px' ? [['padding-left', literal(before)] as Decl] : []), ...(after !== '0px' ? [['padding-right', literal(after)] as Decl] : [])];

  return { kind: NodeKind.Text, name, text: run.text.trim(), decls: [['white-space', literal('pre')], ...gaps, ...textDecls(run.style, parent, context.sources)] };
}

function convert(node: FigmaNode, parent: Frame, context: Context): DesignNode | null {
  const refs = node.componentPropertyReferences ?? {};
  const shownBy = (refs.visible ? context.keys.get(refs.visible) : undefined) ?? context.claims.get(claimKey(OverrideKind.Visible, context.trail));
  if (node.visible === false && !shownBy) {
    return context.keepHidden ? hiddenCopy(node, parent, context) : null;
  }
  const name = node.name;
  const placed = [...absoluteDecls(node, parent)];

  if (node.type === 'TEXT') {
    const textBy = (refs.characters ? context.keys.get(refs.characters) : undefined) ?? context.claims.get(claimKey(OverrideKind.Text, context.trail));

    const runs = runsOf(node);
    if (runs) {
      return lineOf(name, placed, runs.map((run, at) => runNode(`${name} run ${at + 1}`, run, parent, context)));
    }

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
  if (node.type === INSTANCE && node.componentId && context.names.has(node.componentId) && !repaintsStroke(node, context.sources.file)) {
    return { kind: NodeKind.Instance, name, shownBy, componentId: setOf(node.componentId, context), ...instanceProps(node, context), decls: [...placed, ...boxDecls(node, parent, context.sources).filter(([property]) => property === 'flex' || property === 'align-self')] };
  }

  const drawing = node.children?.length ? vectorOf(node, placed, shownBy, context) : null;

  return drawing ?? box(node, parent, context, placed, shownBy);
}

function vectorOf(node: FigmaNode, placed: BoxNode['decls'], shownBy: string | undefined, context: Context): VectorNode | null {
  const paths = drawingOf(node);
  if (!paths) {
    VECTOR_TYPES.has(node.type) && context.warnings.push(`"${node.name}" is a vector without readable geometry, request the file with geometry=paths`);

    return null;
  }
  const box = ownSize(node);
  const size = (value: number | undefined) => (value === undefined || !Number.isFinite(value) ? DEFAULT_ICON_SIZE : Math.max(Math.round(value * 100) / 100, HAIRLINE));

  return { kind: NodeKind.Vector, name: node.name, shownBy, decls: placed, width: size(box?.width), height: size(box?.height), fill: paths[0]?.fill ?? CURRENT_COLOUR, paths };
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

  for (const override of context.overrides.get(setOf(node.componentId!, context)) ?? []) {
    const value = valueAt(node, override);
    const url = override.kind === OverrideKind.Image && typeof value === 'string' ? context.sources.images[value] : value;
    if (url !== null && url !== undefined && url !== '' && url !== fallbackOf(override, context)) {
      props[override.key] = url;
    }
  }

  return { props, swaps };
}

function fallbackOf(override: Override, context: Context): string | boolean {
  return override.kind === OverrideKind.Image ? (context.sources.images[String(override.fallback)] ?? '') : override.fallback;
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
  const imageBy = context.claims.get(claimKey(OverrideKind.Image, context.trail));
  const children = (node.children ?? []).flatMap((child, at) => {
    context.trail.push(at);
    const converted = convert(child, frame, context);
    context.trail.pop();

    return converted ?? [];
  });

  return { kind: NodeKind.Box, name: node.name, shownBy, imageBy, decls: [...placed, ...boxDecls(node, parent, context.sources).filter(([property]) => !(placed.length && property === 'position'))], children };
}

function looksDetached(node: FigmaNode, context: Context): boolean {
  return context.known.has(node.name.toLowerCase());
}

function rootOf(node: FigmaNode, context: Context): BoxNode {
  const frame: Frame = { layout: null };

  return box(node, frame, context, []);
}

function standalone(node: FigmaNode, base: Omit<Context, 'keys' | 'warnings' | 'claims' | 'trail'>, description: string): DesignComponent {
  const keys = new Map<string, string>();
  const claims = new Map<string, string>();
  const props = [...propsOf(node.componentPropertyDefinitions ?? {}, keys), ...overrideProps(node.id, base, claims)];
  const context: Context = { ...base, keys, claims, trail: [], warnings: [] };

  return { id: node.id, name: node.name, description, props, variants: [{ values: {}, root: rootOf(node, context) }], warnings: context.warnings };
}

function fromSet(set: FigmaNode, members: FigmaNode[], base: Omit<Context, 'keys' | 'warnings' | 'claims' | 'trail'>, description: string): DesignComponent {
  const keys = new Map<string, string>();
  const claims = new Map<string, string>();
  const props = [...propsOf(set.componentPropertyDefinitions ?? {}, keys), ...overrideProps(set.id, base, claims)];
  const context: Context = { ...base, keepHidden: true, keys, claims, trail: [], warnings: [] };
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
    variants.push({ values, root: rootOf(member, context), sourceId: member.id });
  }

  const defaults = JSON.stringify(Object.fromEntries([...axes].map(([key, axis]) => [key, String(axis.fallback)])));
  variants.sort((a, b) => Number(JSON.stringify(b.values) === defaults) - Number(JSON.stringify(a.values) === defaults));

  return { id: set.id, name: set.name, description, props, variants, warnings: context.warnings };
}

function baseOf(whole: FigmaFile, variables: VariableNames, images: ImageUrls): Omit<Context, 'keys' | 'warnings' | 'claims' | 'trail'> {
  const file = withSharedMasters(whole);
  const sources: StyleSources = { file, variables, images };
  const held = new Set<string>();
  const known = new Set<string>();
  walk(file.document, (node, insideSet) => {
    node.type === COMPONENT && held.add(node.id);
    if (node.type === COMPONENT_SET || (node.type === COMPONENT && !insideSet)) {
      known.add(node.name.toLowerCase());
    }
  });
  const names = new Set(Object.keys(file.components ?? {}).filter((id) => held.has(id)));

  return { sources, names, known, overrides: overridesOf(file), keepHidden: false };
}

export function readFrame(file: FigmaFile, node: FigmaNode, variables: VariableNames = {}, images: ImageUrls = {}): { root: BoxNode; warnings: string[] } {
  const context: Context = { ...baseOf(file, variables, images), keys: new Map(), claims: new Map(), trail: [], warnings: [] };

  return { root: rootOf(node, context), warnings: context.warnings };
}

export function readFigmaFile(whole: FigmaFile, variables: VariableNames = {}, images: ImageUrls = {}): DesignFile {
  const file = withSharedMasters(whole);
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
