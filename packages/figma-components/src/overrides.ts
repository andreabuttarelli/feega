import type { FigmaFile, FigmaNode } from './figma-file';
import { imagePaints, imageRefOf } from './images';
import { camel } from './safe';

export enum OverrideKind {
  Text = 'text',
  Visible = 'visible',
  Image = 'image'
}

export type Override = { kind: OverrideKind; path: number[]; label: string; key: string; fallback: string | boolean };

export type Overrides = Map<string, Override[]>;

const INSTANCE = 'INSTANCE';
const TEXT = 'TEXT';
const PATH_SEPARATOR = '.';
const FALLBACK_KEY: Record<OverrideKind, string> = { [OverrideKind.Text]: 'text', [OverrideKind.Visible]: 'show', [OverrideKind.Image]: 'image' };

export const claimKey = (kind: OverrideKind, path: number[]) => `${kind}:${path.join(PATH_SEPARATOR)}`;

const imageOf = (node: FigmaNode): string => imageRefOf(imagePaints(node.fills)[0] ?? { type: '' }) ?? '';

const shown = (node: FigmaNode) => node.visible !== false;

type Found = Omit<Override, 'key'>;

function compare(main: FigmaNode, copy: FigmaNode, path: number[], found: Found[]) {
  (main.children ?? []).forEach((original, at) => {
    const changed = copy.children?.[at];
    if (!changed) {
      return;
    }
    const here = [...path, at];
    const refs = original.componentPropertyReferences ?? {};
    if (original.type === TEXT && !refs.characters && changed.characters !== original.characters) {
      found.push({ kind: OverrideKind.Text, path: here, label: original.name, fallback: original.characters ?? '' });
    }
    if (!refs.visible && shown(original) !== shown(changed)) {
      found.push({ kind: OverrideKind.Visible, path: here, label: original.name, fallback: shown(original) });
    }
    if (imageOf(original) !== imageOf(changed) && imageOf(changed)) {
      found.push({ kind: OverrideKind.Image, path: here, label: original.name, fallback: imageOf(original) });
    }
    if (original.type !== INSTANCE) {
      compare(original, changed, here, found);
    }
  });
}

function index(node: FigmaNode, into: Map<string, FigmaNode>) {
  into.set(node.id, node);
  node.children?.forEach((child) => index(child, into));
}

function instancesOf(node: FigmaNode, into: FigmaNode[]) {
  node.type === INSTANCE && into.push(node);
  node.children?.forEach((child) => instancesOf(child, into));
}

export function overridesOf(file: FigmaFile): Overrides {
  const byId = new Map<string, FigmaNode>();
  const instances: FigmaNode[] = [];
  index(file.document, byId);
  instancesOf(file.document, instances);
  const result: Overrides = new Map();

  for (const instance of instances) {
    const main = instance.componentId ? byId.get(instance.componentId) : undefined;
    if (!main) {
      continue;
    }
    const setId = file.components?.[main.id]?.componentSetId ?? main.id;
    const found: Found[] = [];
    compare(main, instance, [], found);
    const list = result.get(setId) ?? [];
    const taken = new Set([...Object.keys(byId.get(setId)?.componentPropertyDefinitions ?? {}).map((label) => camel(label, 'prop')), ...list.map((one) => one.key)]);

    for (const one of found.filter((entry) => !list.some((known) => claimKey(known.kind, known.path) === claimKey(entry.kind, entry.path)))) {
      const base = camel(one.label, FALLBACK_KEY[one.kind]);
      let key = base;
      for (let n = 2; taken.has(key); n++) {
        key = `${base}${n}`;
      }
      taken.add(key);
      list.push({ ...one, key });
    }
    result.set(setId, list);
  }

  return result;
}

export function valueAt(instance: FigmaNode, override: Override): string | boolean | null {
  let node: FigmaNode | undefined = instance;
  for (const at of override.path) {
    node = node?.children?.[at];
  }
  if (!node) {
    return null;
  }
  if (override.kind === OverrideKind.Text) {
    return node.characters ?? null;
  }

  return override.kind === OverrideKind.Visible ? shown(node) : imageOf(node);
}
