import { fontFamilyOf } from '@feega/live-edit/known-values';
import { docOfBoxes } from '@feega/figma-components/page-read';
import type { ScreenSource } from '@feega/figma-components/page-plan';
import { WidthClass, byWidthClass, isScreenSize, screenName, widthClassOf } from '@feega/figma-components/screens';
import { camel, hexColour, slug } from '@feega/figma-components/safe';
import { NodeKind, PropKind, type BoxNode, type DesignComponent, type DesignFile, type DesignNode, type PropDef, type Variant } from '@feega/figma-components/tree';
import { NodeKind as DrawnKind, type DesignNode as DrawnNode, type VectorNode as DrawnVector } from '../design-paste/design-node';
import type { DesignSource } from '../figma-components';
import { boardsOf } from './file-outline';
import { Naming, penpotScene } from '../penpot-paste/penpot-scene';

type Json = Record<string, unknown>;
type Group = { id: string; label: string; members: { component: Json; pairs: [name: string, value: string][] }[] };

const CURRENT_COLOUR = 'currentColor';
const UNFILLED = 'none';
const TRANSLUCENT = /^rgba\((\d{1,3}), (\d{1,3}), (\d{1,3}), ([\d.]+)\)$/;
const HEX_RADIX = 16;
const HEX_DIGITS = 2;
const CHANNEL_MAX = 255;
const SQUARE_CAPS = false;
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

type Paint = { hex: string; alpha: number | undefined };

function paintOf(value: string): Paint | null {
  const hex = hexColour(value);
  if (hex) {
    return { hex, alpha: undefined };
  }

  const match = TRANSLUCENT.exec(value);
  const channels = match ? match.slice(1, 4).map(Number) : [];
  if (!match || channels.some((channel) => channel > CHANNEL_MAX)) {
    return null;
  }

  return { hex: `#${channels.map((channel) => channel.toString(HEX_RADIX).padStart(HEX_DIGITS, '0')).join('')}`, alpha: Math.min(1, Number(match[4])) };
}

function vectorOf(node: DrawnVector, warnings: string[]): DesignNode {
  const { art } = node;
  const unfilled = art.fill === UNFILLED;
  const paint = typeof art.fill === 'string' ? paintOf(art.fill) : null;
  const stroke = art.stroke && paintOf(art.stroke.colour);
  const alpha = paint?.alpha ?? stroke?.alpha;
  if (typeof art.fill !== 'string') {
    warnings.push(`"${node.name}" has a gradient fill, drawn in the current colour`);
  }

  return {
    kind: NodeKind.Vector,
    name: node.name ?? '',
    decls: node.decls.map(([property, literal]) => [property, { literal }]),
    width: art.width,
    height: art.height,
    fill: unfilled ? UNFILLED : (paint?.hex ?? CURRENT_COLOUR),
    paths: [{ d: art.path, evenOdd: art.evenOdd, ...(alpha !== undefined && { opacity: alpha }), ...(art.stroke && stroke && { stroke: { colour: stroke.hex, width: art.stroke.width, round: SQUARE_CAPS } }) }]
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

export const MAX_COMPONENTS = 80;

export function penpotDesignFile(file: unknown): DesignFile {
  const groups = groupsOf(file);
  const skipped: string[] = groups.length > MAX_COMPONENTS ? [`Large file: the first ${MAX_COMPONENTS} of ${groups.length} components are read. Import again from a smaller file for the rest.`] : [];
  const components = groups.slice(0, MAX_COMPONENTS).flatMap((group): DesignComponent[] => {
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

const SCREEN_ID_PREFIX = 'screen-';
const SCREEN_FALLBACK = 'screen';

type Drawn = { widthClass: WidthClass; width: number; height: number; root: BoxNode; warnings: string[] };

function boardSize(file: unknown, id: string, pageId: string): { width: number; height: number } {
  const index = objectOf(objectOf(objectOf(file).data).pagesIndex);
  const box = objectOf(objectOf(objectOf(index[pageId]).objects)[id]);

  return { width: Number(box.width) || 0, height: Number(box.height) || 0 };
}

function drawnOf(file: unknown, id: string, pageId: string, name: string): Drawn | null {
  const { width, height } = boardSize(file, id, pageId);
  const scene = isScreenSize(width, height) ? penpotScene(file, id, Naming.Plain, pageId) : null;
  const [first] = scene?.nodes ?? [];
  if (!scene || !first || first.kind !== DrawnKind.Box) {
    return null;
  }
  const warnings: string[] = scene.leftOut ? [`${name}: ${scene.leftOut} images or embedded SVG left out`] : [];
  const root = nodeOf(first, warnings) as BoxNode;

  return { widthClass: widthClassOf(width), width, height, root, warnings };
}

export function penpotScreens(file: unknown): ScreenSource[] {
  const mains = new Set(Object.values(objectOf(objectOf(objectOf(file).data).components)).map((each) => textOf(objectOf(each).mainInstanceId)));
  const groups = new Map<string, { name: string; frames: Drawn[]; warnings: string[] }>();

  for (const { board, pageId } of boardsOf(file).pages.flatMap((page) => page.boards.map((each) => ({ board: each, pageId: page.id }))).filter(({ board }) => !mains.has(board.id))) {
    const name = screenName(board.name);
    const drawn = drawnOf(file, board.id, pageId, name);
    if (!drawn) {
      continue;
    }
    const group = groups.get(name.toLowerCase()) ?? { name, frames: [], warnings: [] };
    groups.set(name.toLowerCase(), group);
    if (group.frames.some((each) => each.widthClass === drawn.widthClass)) {
      group.warnings.push(`${name}: two ${drawn.widthClass} boards, "${board.name}" left out`);
      continue;
    }
    group.frames.push(drawn);
  }

  return [...groups.values()].map(({ name, frames, warnings }) => {
    const ordered = [...frames].sort((a, b) => byWidthClass(a.widthClass, b.widthClass));
    const at = slug(name, SCREEN_FALLBACK);
    const doc = () => docOfBoxes(name, at, ordered, [...warnings, ...ordered.flatMap((each) => each.warnings)]);

    return {
      id: `${SCREEN_ID_PREFIX}${at}`,
      name,
      slug: at,
      warnings,
      frames: ordered.map(({ widthClass, width, height, root, warnings: own }) => ({ widthClass, width, height, doc: () => docOfBoxes(name, at, [{ widthClass, root }], own) })),
      doc
    };
  });
}

const FONT_FAMILY_KEY = 'fontFamily';

function familiesOf(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(familiesOf);
  }
  if (!isObject(value)) {
    return [];
  }

  return Object.entries(value).flatMap(([key, each]) => (key === FONT_FAMILY_KEY && typeof each === 'string' && each ? [each] : familiesOf(each)));
}

export const penpotSource = (file: unknown): DesignSource => ({ images: {}, imageRefs: [], fonts: [...new Set(familiesOf(objectOf(file).data).map(fontFamilyOf).filter(Boolean))], read: () => ({ design: penpotDesignFile(file), screens: penpotScreens(file) }) });
