import { tailwindClasses, scopedCss, hasStyle, classOf, Styling } from './emit-style';
import { kebab, type Plan } from './plan';
import { literal } from './safe';
import { PropKind, type PropDef } from './tree';

export type EmittedFile = { path: string; content: string };

export type ComponentRef = { name: string; path: string; named: boolean };

export type Resolve = (componentId: string) => ComponentRef | undefined;

export type Emit = { files: EmittedFile[]; imports: ComponentRef[] };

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
