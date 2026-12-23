import { kebab, ROOT_PATH, type CssDecl, type Plan, type PlanNode, type Rule } from './plan';

export enum Styling {
  ScopedCss = 'css',
  Tailwind = 'tailwind'
}

const INDENT = '  ';
const GROUP = 'group';
const FLEX_WORD: Record<string, string> = { 'flex-start': 'start', center: 'center', 'flex-end': 'end', 'space-between': 'between', baseline: 'baseline' };

const tailwindValue = (value: string) => value.replace(/"/g, "'").replace(/\s+/g, '_');

const arbitrary = ([property, value]: CssDecl) => `[${property}:${tailwindValue(value)}]`;

const TAILWIND: Record<string, (value: string) => string | null> = {
  display: (value) => (value === 'flex' || value === 'inline-flex' || value === 'block' ? value : null),
  'flex-direction': (value) => (value === 'row' || value === 'column' ? `flex-${value === 'row' ? 'row' : 'col'}` : null),
  'justify-content': (value) => (FLEX_WORD[value] ? `justify-${FLEX_WORD[value]}` : null),
  'align-items': (value) => (FLEX_WORD[value] ? `items-${FLEX_WORD[value]}` : null),
  gap: (value) => `gap-[${tailwindValue(value)}]`,
  'background-color': (value) => `bg-[${tailwindValue(value)}]`,
  color: (value) => `text-[color:${tailwindValue(value)}]`,
  'border-radius': (value) => `rounded-[${tailwindValue(value)}]`,
  'font-size': (value) => `text-[length:${tailwindValue(value)}]`,
  'font-weight': (value) => `font-[${tailwindValue(value)}]`
};

export const utility = (decl: CssDecl): string => (decl[1] === 'unset' ? null : TAILWIND[decl[0]]?.(decl[1])) ?? arbitrary(decl);

export const classOf = (plan: Plan): Map<string, string> => {
  const map = new Map<string, string>();
  const visit = (node: PlanNode) => {
    map.set(node.path, node.className);
    node.children.forEach(visit);
  };
  visit(plan.root);

  return map;
};

function selectorOf(plan: Plan, className: string, rule: Rule): string {
  const own = rule.path === ROOT_PATH;
  const rootClass = classOf(plan).get(ROOT_PATH)!;
  const context = `.${rootClass}${rule.attrs.map(([key, value]) => `[data-${kebab(key)}="${value}"]`).join('')}${rule.pseudo?.css ?? ''}`;

  return own ? context : `${context} .${className}`;
}

export function scopedCss(plan: Plan): string {
  const classes = classOf(plan);
  const blocks: string[] = [];
  const grouped = new Map<string, { selectors: string[]; decls: CssDecl[] }>();
  const block = (selectors: string[], decls: CssDecl[]) => `${selectors.join(',\n')} {\n${decls.map(([property, value]) => `${INDENT}${property}: ${value};`).join('\n')}\n}`;

  for (const rule of plan.base) {
    blocks.push(block([selectorOf(plan, classes.get(rule.path)!, rule)], rule.decls));
  }
  for (const rule of plan.variants) {
    const key = JSON.stringify([rule.path, rule.decls]);
    const group = grouped.get(key) ?? { selectors: [], decls: rule.decls };
    group.selectors.push(selectorOf(plan, classes.get(rule.path)!, rule));
    grouped.set(key, group);
  }
  for (const { selectors, decls } of grouped.values()) {
    blocks.push(block(selectors, decls));
  }

  return `${blocks.join('\n\n')}\n`;
}

export function tailwindClasses(plan: Plan): Map<string, string> {
  const by = new Map<string, string[]>();
  const add = (rule: Rule) => {
    const group = rule.path === ROOT_PATH ? '' : 'group-';
    const modifiers = [...rule.attrs.map(([key, value]) => `${group}data-[${kebab(key)}=${value}]:`), rule.pseudo ? `${group}${rule.pseudo.tailwind}:` : ''].join('');
    const list = by.get(rule.path) ?? [];
    list.push(...rule.decls.map((decl) => `${modifiers}${utility(decl)}`));
    by.set(rule.path, list);
  };
  plan.base.forEach(add);
  plan.variants.forEach(add);
  by.set(ROOT_PATH, [GROUP, ...(by.get(ROOT_PATH) ?? [])]);

  return new Map([...by].map(([path, list]) => [path, list.join(' ')]));
}

export const hasStyle = (plan: Plan, styling: Styling): Set<string> => new Set(styling === Styling.Tailwind ? tailwindClasses(plan).keys() : [...plan.base, ...plan.variants].map((rule) => rule.path));
