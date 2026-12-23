import { tailwindClasses, scopedCss, hasStyle, classOf, Styling } from './emit-style';
import { kebab, type Plan } from './plan';
import { literal } from './safe';
import { PropKind, type PropDef, type VectorNode } from './tree';

export enum Framework {
  React = 'react',
  Svelte = 'svelte'
}

export type EmittedFile = { path: string; content: string };

export type PropLink = { from: string; to: string | null; values?: Record<string, string> };

export type ComponentRef = { name: string; path: string; named: boolean; mapping?: PropLink[] };

export type Resolve = (componentId: string) => ComponentRef | undefined;

export type Emit = { files: EmittedFile[]; imports: ComponentRef[]; notes: string[] };

export const INDENT = '  ';

const PLAIN_TEXT = /^[A-Za-z0-9 .,!?'-]*$/;

export const indent = (lines: string[], depth: number) => lines.map((line) => (line ? `${INDENT.repeat(depth)}${line}` : line));

const ATTRIBUTE_TEXT = /^[^"<>{}&\\\r\n\u2028\u2029]*$/;

export const attrValue = (text: string) => (ATTRIBUTE_TEXT.test(text) ? `"${text}"` : `{${literal(text)}}`);

export const quoted = (text: string) => (PLAIN_TEXT.test(text) ? `"${text}"` : null);

export const defaultOf = (prop: PropDef) => (prop.kind === PropKind.Boolean ? String(prop.fallback) : literal(String(prop.fallback)));

export const valuePropsOf = (plan: Plan) => plan.props.filter((prop) => prop.kind !== PropKind.Swap);

export const swapPropsOf = (plan: Plan) => plan.props.filter((prop) => prop.kind === PropKind.Swap);

export const unionOf = (prop: PropDef) => prop.options.map(literal).join(' | ');

export const dataAttrs = (plan: Plan) => plan.axes.map((axis) => ({ name: `data-${kebab(axis.key)}`, key: axis.key }));

export type Styles = { classes: Map<string, string>; names: Map<string, string>; styled: Set<string>; css: string | null };

export function stylesOf(plan: Plan, styling: Styling): Styles {
  const tailwind = styling === Styling.Tailwind ? tailwindClasses(plan) : null;

  return { classes: tailwind ?? classOf(plan), names: classOf(plan), styled: hasStyle(plan, styling), css: tailwind ? null : scopedCss(plan) };
}

export const classValue = (styles: Styles, path: string) => (styles.styled.has(path) ? styles.classes.get(path) : undefined);

export type Dialect = { classAttr: string; evenOdd: string };

export function vectorLines(node: VectorNode, dialect: Dialect, className: string | undefined): string[] {
  const own = className ? ` ${dialect.classAttr}=${attrValue(className)}` : '';
  const paths = node.paths.map(({ d, evenOdd }) => `${INDENT}<path d="${d}" fill="${node.fill}"${evenOdd ? ` ${dialect.evenOdd}="evenodd"` : ''} />`);

  return [`<svg${own} width="${node.width}" height="${node.height}" viewBox="0 0 ${node.width} ${node.height}" overflow="visible" aria-hidden="true">`, ...paths, '</svg>'];
}

export type PropUse = { key: string; value: string | boolean };

export function propsFor(ref: ComponentRef, props: Record<string, string | boolean>, notes: string[]): PropUse[] {
  const entries = Object.entries(props);
  if (!ref.mapping) {
    return entries.map(([key, value]) => ({ key, value }));
  }

  return entries.flatMap(([key, value]) => {
    const link = ref.mapping!.find((candidate) => candidate.from === key);
    if (!link || link.to === null) {
      notes.push(`${ref.name}: property "${key}" has no counterpart, not passed`);

      return [];
    }
    if (!link.values || typeof value === 'boolean') {
      return [{ key: link.to, value }];
    }
    const mapped = link.values[value];
    if (mapped === undefined) {
      notes.push(`${ref.name}: value "${value}" of "${key}" has no counterpart in "${link.to}", not passed`);

      return [];
    }

    return [{ key: link.to, value: mapped }];
  });
}
