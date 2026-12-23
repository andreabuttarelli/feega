import { planDesign, type ImportPlan } from '@feega/figma-components/import-plan';
import { LINKS_FILE, parseLinks } from '@feega/figma-components/links';
import { camel, hexColour, slug } from '@feega/figma-components/safe';
import { NodeKind, PropKind, type BoxNode, type DesignComponent, type DesignFile, type DesignNode, type PropDef, type Variant } from '@feega/figma-components/tree';
import { NodeKind as DrawnKind, type DesignNode as DrawnNode, type VectorNode as DrawnVector } from '../design-paste/design-node';
import type { FigmaComponentsDeps } from '../figma-components';
import { Naming, penpotScene } from '../penpot-paste/penpot-scene';

type Json = Record<string, unknown>;
type Group = { id: string; label: string; members: { component: Json; pairs: [name: string, value: string][] }[] };

export type PenpotComponentsDeps = Omit<FigmaComponentsDeps, 'file'> & { file: () => Promise<unknown> };

const CURRENT_COLOUR = 'currentColor';
const DEFAULT_OPTION = 'default';

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const objectOf = (value: unknown): Json => (isObject(value) ? value : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const option = (value: string) => slug(value, DEFAULT_OPTION);

function pairsOf(component: Json): [string, string][] {
  return listOf(component.variantProperties)
    .map(objectOf)
    .map((property): [string, string] => [textOf(property.name), textOf(property.value)])
    .filter(([name]) => name !== '');
}

function groupsOf(file: unknown): Group[] {
  const components = Object.values(objectOf(objectOf(objectOf(file).data).components)).map(objectOf).filter((component) => component.deleted !== true && textOf(component.mainInstanceId));
  const groups = new Map<string, Group>();

  for (const component of components) {
    const id = textOf(component.variantId) || textOf(component.id);
    const group = groups.get(id) ?? { id, label: textOf(component.name), members: [] };
    group.members.push({ component, pairs: pairsOf(component) });
    groups.set(id, group);
  }

  return [...groups.values()];
}

function vectorOf(node: DrawnVector, warnings: string[]): DesignNode {
  const { art } = node;
  const fill = typeof art.fill === 'string' ? hexColour(art.fill) : null;
  if (typeof art.fill !== 'string') {
    warnings.push(`"${node.name}" has a gradient fill, drawn in the current colour`);
  }

  return {
    kind: NodeKind.Vector,
    name: node.name ?? '',
    decls: node.decls.map(([property, literal]) => [property, { literal }]),
    width: art.width,
    height: art.height,
    fill: fill ?? CURRENT_COLOUR,
    paths: [{ d: art.path, evenOdd: art.evenOdd }]
  };
}

function nodeOf(node: DrawnNode, warnings: string[]): DesignNode {
  if (node.kind === DrawnKind.Vector) {
    return vectorOf(node, warnings);
  }

  const decls = node.decls.map(([property, literal]): [string, { literal: string }] => [property, { literal }]);
  if (node.kind === DrawnKind.Text) {
    return { kind: NodeKind.Text, name: node.name ?? '', decls, text: node.text };
  }

  return { kind: NodeKind.Box, name: node.name ?? '', decls, children: node.children.map((child) => nodeOf(child, warnings)) };
}

function rootOf(file: unknown, component: Json, warnings: string[]): BoxNode | null {
  const scene = penpotScene(file, textOf(component.mainInstanceId), Naming.Plain);
  const [drawn] = scene?.nodes ?? [];
  if (!scene || !drawn || drawn.kind !== DrawnKind.Box) {
    warnings.push(`"${textOf(component.name)}" has no drawn main board`);

    return null;
  }
  if (scene.leftOut) {
    warnings.push(`"${textOf(component.name)}": ${scene.leftOut} images or embedded SVG left out`);
  }

  return nodeOf(drawn, warnings) as BoxNode;
}

function axesOf(group: Group): PropDef[] {
  const names = [...new Set(group.members.flatMap(({ pairs }) => pairs.map(([name]) => name)))];

  return names.map((label) => {
    const values = group.members.flatMap(({ pairs }) => pairs.filter(([name]) => name === label).map(([, value]) => option(value)));
    const options = [...new Set(values)];

    return { key: camel(label, 'variant'), label, kind: PropKind.Variant, options, fallback: options[0] ?? DEFAULT_OPTION };
  });
}

function variantsOf(file: unknown, group: Group, axes: PropDef[], warnings: string[]): Variant[] {
  const seen = new Set<string>();
  const variants: Variant[] = [];

  for (const { component, pairs } of group.members) {
    const values = Object.fromEntries(axes.map((axis) => [axis.key, option(pairs.find(([name]) => camel(name, 'variant') === axis.key)?.[1] ?? String(axis.fallback))]));
    const identity = JSON.stringify(values);
    const root = rootOf(file, component, warnings);
    if (!root) {
      continue;
    }
    if (seen.has(identity)) {
      warnings.push(`variant "${textOf(component.name)}" repeats an earlier combination, dropped`);
      continue;
    }
    seen.add(identity);
    variants.push({ values, root });
  }

  const defaults = JSON.stringify(Object.fromEntries(axes.map((axis) => [axis.key, String(axis.fallback)])));

  return variants.sort((a, b) => Number(JSON.stringify(b.values) === defaults) - Number(JSON.stringify(a.values) === defaults));
}

export function penpotDesignFile(file: unknown): DesignFile {
  const skipped: string[] = [];
  const components = groupsOf(file).flatMap((group): DesignComponent[] => {
    const warnings: string[] = [];
    const axes = axesOf(group);
    const variants = variantsOf(file, group, axes, warnings);
    if (!variants.length) {
      skipped.push(...warnings);

      return [];
    }

    return [{ id: group.id, name: group.label, description: '', props: axes, variants, warnings }];
  });

  return { components, warnings: [...skipped, ...components.flatMap((component) => component.warnings.map((warning) => `${component.name}: ${warning}`))] };
}

export async function proposePenpotComponents({ enabled, file, project, read }: PenpotComponentsDeps): Promise<ImportPlan | null> {
  if (!enabled()) {
    return null;
  }
  const links = parseLinks(await read(LINKS_FILE));

  return planDesign({ ...(await project()), design: penpotDesignFile(await file()), links });
}
