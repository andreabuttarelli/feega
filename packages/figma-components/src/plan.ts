import { ENABLED_STATES, isStateName, STATE_PSEUDO, type Pseudo, type Tag } from './states';
import { cssProperty, cssValue, pascal, slug } from './safe';
import { resolveValue, type ProjectToken } from './tokens';
import { NodeKind, PropKind, type BoxNode, type DesignComponent, type DesignNode, type PropDef, type Variant } from './tree';

export type CssDecl = [property: string, value: string];

export type Rule = { path: string; attrs: [key: string, value: string][]; pseudo: Pseudo | null; decls: CssDecl[] };

export type PlanNode = { node: DesignNode; path: string; className: string; children: PlanNode[] };

export type Plan = {
  name: string;
  stem: string;
  tag: Tag;
  props: PropDef[];
  axes: PropDef[];
  root: PlanNode;
  base: Rule[];
  variants: Rule[];
};

const STATE_KEY = 'state';
export const ROOT_PATH = '0';
const BUTTON_RESET: CssDecl[] = [['border', 'none'], ['cursor', 'pointer']];
const BUTTON_ROLE = /button|btn|cta/i;

export const kebab = (key: string) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const isStateAxis = (prop: PropDef) => prop.key === STATE_KEY && prop.kind === PropKind.Variant && prop.options.every(isStateName);

function resolved(node: DesignNode, tokens: ProjectToken[]): CssDecl[] {
  if (node.kind === NodeKind.Slot) {
    return [];
  }

  return node.decls.flatMap(([property, value]) => {
    const name = cssProperty(property);
    const safe = cssValue(resolveValue(value, tokens));

    return name && safe ? [[name, safe] as CssDecl] : [];
  });
}

function nodeOf(node: DesignNode, path: string, className: string, taken: Set<string>, root: string): PlanNode {
  const children = node.kind === NodeKind.Box ? node.children : [];

  return {
    node,
    path,
    className,
    children: children.map((child, index) => {
      const base = `${root}__${slug(child.kind === NodeKind.Text && child.textBy ? child.textBy : child.name, 'part')}`;
      let name = base;
      for (let n = 2; taken.has(name); n++) {
        name = `${base}-${n}`;
      }
      taken.add(name);

      return nodeOf(child, `${path}.${index}`, name, taken, root);
    })
  };
}

function flatten(node: DesignNode, path: string, tokens: ProjectToken[], into: Map<string, CssDecl[]>) {
  into.set(path, resolved(node, tokens));
  if (node.kind === NodeKind.Box) {
    node.children.forEach((child, index) => flatten(child, `${path}.${index}`, tokens, into));
  }
}

const decls = (root: BoxNode, tokens: ProjectToken[]) => {
  const map = new Map<string, CssDecl[]>();
  flatten(root, '0', tokens, map);

  return map;
};

function diff(from: CssDecl[], to: CssDecl[]): CssDecl[] {
  const before = new Map(from);
  const after = new Map(to);
  const changed = to.filter(([property, value]) => before.get(property) !== value);
  const removed = from.filter(([property]) => !after.has(property)).map(([property]): CssDecl => [property, 'unset']);

  return [...changed, ...removed];
}

const sameValues = (a: Record<string, string>, b: Record<string, string>, keys: string[]) => keys.every((key) => a[key] === b[key]);

export function planOf(component: DesignComponent, tokens: ProjectToken[]): Plan {
  const name = pascal(component.name, 'Component');
  const stem = slug(component.name, 'component');
  const [first] = component.variants;
  const tag: Tag = BUTTON_ROLE.test(component.name) ? 'button' : 'div';
  const stateAxis = component.props.find(isStateAxis);
  const axes = component.props.filter((prop) => prop.kind === PropKind.Variant && prop !== stateAxis);
  const props = component.props.filter((prop) => prop !== stateAxis);
  const axisKeys = axes.map((axis) => axis.key);
  const defaults = first!;
  const baseMap = decls(defaults.root, tokens);
  const taken = new Set([stem]);
  const root = nodeOf(defaults.root, '0', stem, taken, stem);
  const base = [...baseMap].map(([path, list]): Rule => ({ path, attrs: [], pseudo: null, decls: path === ROOT_PATH && tag === 'button' ? [...BUTTON_RESET.filter(([property]) => !list.some(([own]) => own === property)), ...list] : list })).filter((rule) => rule.decls.length > 0);
  const stateOf = (variant: Variant) => (stateAxis ? variant.values[stateAxis.key] : undefined);
  const pseudoOf = (variant: Variant): Pseudo | null => STATE_PSEUDO[stateOf(variant) ?? '']?.(tag) ?? null;
  const rested = (variant: Variant) => !stateAxis || ENABLED_STATES.has(stateOf(variant) ?? '');
  const variants: Rule[] = [];

  for (const variant of component.variants.slice(1)) {
    const attrs = axisKeys.filter((key) => variant.values[key] !== defaults.values[key]).map((key): [string, string] => [key, variant.values[key]!]);
    const pseudo = pseudoOf(variant);
    if (attrs.length === 0 && !pseudo) {
      continue;
    }
    const rest = rested(variant) ? undefined : component.variants.find((other) => rested(other) && sameValues(other.values, variant.values, axisKeys));
    const reference = rest && rest !== variant ? decls(rest.root, tokens) : baseMap;
    for (const [path, list] of decls(variant.root, tokens)) {
      const changed = diff(reference.get(path) ?? [], list);
      if (changed.length > 0) {
        variants.push({ path, attrs, pseudo, decls: changed });
      }
    }
  }

  return { name, stem, tag, props, axes, root, base, variants };
}
