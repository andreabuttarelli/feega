import { attrValue, classValue, dataAttrs, defaultOf, indent, quoted, stylesOf, swapPropsOf, unionOf, valuePropsOf, vectorLines, propsFor, type Emit, type ComponentRef, type Resolve, type Styles } from './emit-shared';
import type { Styling } from './emit-style';
import type { Plan, PlanNode } from './plan';
import { literal } from './safe';
import { NodeKind, PropKind, type InstanceNode } from './tree';

export type InstanceScope = { notes: string[]; owner: string; resolve: Resolve; imports: Map<string, ComponentRef> };

type Scope = InstanceScope & { plan: Plan; styles: Styles };

const textExpression = (text: string) => quoted(text)?.slice(1, -1) ?? `{${literal(text)}}`;

function attribute(key: string, value: string | boolean): string {
  if (typeof value === 'boolean') {
    return value ? key : `${key}={false}`;
  }

  return quoted(value) ? `${key}=${quoted(value)}` : `${key}={${literal(value)}}`;
}

const backgroundStyle = (key: string) => ' style={{ backgroundImage: `url(${' + key + '})` }}';

function wrap(lines: string[], shownBy: string | undefined): string[] {
  if (!shownBy) {
    return lines;
  }
  if (lines.length === 1 && lines[0]!.startsWith('{') && lines[0]!.endsWith('}')) {
    return [`{${shownBy} && ${lines[0]!.slice(1, -1)}}`];
  }

  return [`{${shownBy} && (`, ...indent(lines, 1), ')}'];
}

export function instance(node: InstanceNode, scope: InstanceScope): string[] {
  const target = scope.resolve(node.componentId);
  if (!target) {
    scope.notes.push(`${scope.owner}: "${node.name}" left out, its component was not imported`);

    return [];
  }
  scope.imports.set(target.path, target);
  const swaps = Object.entries(node.swaps).flatMap(([key, id]) => {
    const swapped = scope.resolve(id);
    if (swapped) {
      scope.imports.set(swapped.path, swapped);
    }

    return swapped ? [`${key}={<${swapped.name} />}`] : [];
  });
  const attributes = [...propsFor(target, node.props, scope.notes).map(({ key, value }) => attribute(key, value)), ...swaps];

  return [`<${[target.name, ...attributes].join(' ')} />`];
}

function render(planNode: PlanNode, scope: Scope, root = false): string[] {
  const { node } = planNode;
  const className = classValue(scope.styles, planNode.path);
  const classAttr = className ? ` className=${attrValue(className)}` : '';
  if (node.kind === NodeKind.Slot) {
    return wrap([`{${node.prop}}`], node.shownBy);
  }
  if (node.kind === NodeKind.Vector) {
    return wrap(vectorLines(node, { classAttr: 'className', evenOdd: 'fillRule', clipPath: 'clipPath' }, className), node.shownBy);
  }
  if (node.kind === NodeKind.Instance) {
    return wrap(instance(node, scope), node.shownBy);
  }
  if (node.kind === NodeKind.Text) {
    const content = node.textBy ? `{${node.textBy}}` : textExpression(node.text);

    return wrap([`<span${classAttr}>${content}</span>`], node.shownBy);
  }
  const extra = root ? [...dataAttrs(scope.plan).map(({ name, key }) => ` ${name}={${key}}`), ' {...rest}'].join('') : '';
  const image = node.kind === NodeKind.Box && node.imageBy ? backgroundStyle(node.imageBy) : '';
  const open = `<${root ? scope.plan.tag : 'div'}${classAttr}${image}${extra}`;
  if (planNode.children.length === 0) {
    return wrap([`${open} />`], node.shownBy);
  }
  const inner = planNode.children.flatMap((child) => render(child, scope));
  const tag = root ? scope.plan.tag : 'div';

  return wrap([`${open}>`, ...indent(inner, 1), `</${tag}>`], node.shownBy);
}

function typeOf(plan: Plan): string[] {
  const lines = [
    ...plan.props.flatMap((prop) => {
      const type = { [PropKind.Variant]: unionOf(prop), [PropKind.Boolean]: 'boolean', [PropKind.Text]: 'string', [PropKind.Swap]: 'ReactNode' }[prop.kind];

      return [`${prop.key}?: ${type};`];
    })
  ];
  const element = plan.tag === 'button' ? "'button'" : "'div'";
  if (plan.props.length === 0) {
    return [`export type ${plan.name}Props = ComponentPropsWithoutRef<${element}>;`];
  }

  return [
    `type ${plan.name}Own = {`,
    ...indent(lines, 1),
    '};',
    '',
    `export type ${plan.name}Props = ${plan.name}Own & Omit<ComponentPropsWithoutRef<${element}>, keyof ${plan.name}Own | 'children'>;`
  ];
}

export function emitReact(plan: Plan, resolve: Resolve, styling: Styling): Emit {
  const styles = stylesOf(plan, styling);
  const scope: Scope = { notes: [], owner: plan.name, plan, styles, resolve, imports: new Map() };
  const body = render(plan.root, scope, true);
  const names = [...valuePropsOf(plan), ...swapPropsOf(plan)].map((prop) => (prop.kind === PropKind.Swap ? prop.key : `${prop.key} = ${defaultOf(prop)}`));
  const needsNode = swapPropsOf(plan).length > 0;
  const imports = [
    `import type { ComponentPropsWithoutRef${needsNode ? ', ReactNode' : ''} } from 'react';`,
    ...(styles.css ? [`import './${plan.stem}.css';`] : []),
    ...[...scope.imports.values()].map((ref) => (ref.named ? `import { ${ref.name} } from '${ref.path}';` : `import ${ref.name} from '${ref.path}';`))
  ];
  const lines = [
    ...imports,
    '',
    ...typeOf(plan),
    '',
    `export function ${plan.name}({ ${[...names, '...rest'].join(', ')} }: ${plan.name}Props) {`,
    '  return (',
    ...indent(body, 2),
    '  );',
    '}'
  ];
  const files = [{ path: `${plan.name}.tsx`, content: `${lines.join('\n')}\n` }, ...(styles.css ? [{ path: `${plan.stem}.css`, content: styles.css }] : [])];

  return { files, imports: [...scope.imports.values()], notes: scope.notes };
}
