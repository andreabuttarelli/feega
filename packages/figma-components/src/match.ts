import type { ComponentRef, PropLink } from './emit-shared';
import type { Links } from './links';
import { fillOf, nearestName } from './fill-names';
import { pascal } from './safe';
import { PropKind, type DesignComponent, type PropDef } from './tree';

export enum Proposal {
  Link = 'link',
  Add = 'add',
  Skip = 'skip'
}

export type ExistingProp = { key: string; options?: string[] };

export type ExistingComponent = ComponentRef & { props?: ExistingProp[] };

export enum Fit {
  Same = 'same',
  Proposed = 'proposed',
  Unmapped = 'unmapped'
}

export type Suggestion = PropLink & { fit: Fit };

export type Match = { component: DesignComponent; action: Proposal; target?: ComponentRef; suggestions?: Suggestion[] };

const SYNONYMS = [
  ['variant', 'type', 'kind', 'intent', 'appearance', 'tone', 'style'],
  ['label', 'text', 'title', 'children', 'caption'],
  ['size', 'scale'],
  ['showIcon', 'withIcon', 'hasIcon'],
  ['disabled', 'isDisabled']
];

const STATE_KEY = 'state';

const VALUE_SYNONYMS = [
  ['primary', 'main', 'brand', 'filled', 'solid'],
  ['secondary', 'quiet', 'subtle', 'muted', 'soft'],
  ['danger', 'destructive', 'critical', 'error', 'invalid'],
  ['small', 'sm', 'compact'],
  ['medium', 'md'],
  ['large', 'lg', 'big']
];

const sameWord = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const alike = (a: string, b: string) => sameWord(a, b) || VALUE_SYNONYMS.some((words) => words.some((word) => sameWord(word, a)) && words.some((word) => sameWord(word, b)));

const ROLE_ALIASES: Record<string, string> = { btn: 'button', cta: 'button', ctabutton: 'button', textfield: 'input', textinput: 'input', checkboxinput: 'checkbox' };

const lastSegment = (name: string) => name.split('/').pop() ?? name;

export function roleOf(name: string): string {
  const flat = pascal(lastSegment(name), '').toLowerCase().replace(/s$/, '');

  return ROLE_ALIASES[flat] ?? flat;
}

function valuesOf(component: DesignComponent, prop: PropDef, mine: string[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const option of prop.options) {
    const found = mine.find((candidate) => alike(candidate, option));
    found && (values[option] = found);
  }
  for (const option of prop.options) {
    const fill = values[option] ? null : fillOf(component, prop.key, option);
    const free = mine.filter((candidate) => !Object.values(values).includes(candidate));
    const near = fill ? nearestName(fill, free) : undefined;
    near && (values[option] = near);
  }

  return values;
}

export function suggestMapping(component: DesignComponent, target: ExistingComponent): Suggestion[] | undefined {
  if (!target.props) {
    return undefined;
  }
  const free = new Map(target.props.map((prop) => [prop.key, prop]));

  return component.props.filter((prop) => prop.key !== STATE_KEY && prop.kind !== PropKind.Swap).map((prop): Suggestion => {
    const same = free.get(prop.key);
    const group = SYNONYMS.find((words) => words.includes(prop.key));
    const near = group?.map((word) => free.get(word)).find((candidate) => candidate !== undefined);
    const chosen = same ?? near;
    if (!chosen) {
      return { from: prop.key, to: null, fit: Fit.Unmapped };
    }
    free.delete(chosen.key);
    const values = chosen.options ? valuesOf(component, prop, chosen.options) : undefined;

    return { from: prop.key, to: chosen.key, values, fit: same && sameWord(same.key, prop.key) && Object.keys(values ?? {}).length === prop.options.length ? Fit.Same : Fit.Proposed };
  });
}

export function matchComponents(components: DesignComponent[], existing: ExistingComponent[], links: Links): Match[] {
  const byRole = new Map(existing.map((ref) => [roleOf(ref.name), ref]));

  return components.map((component) => {
    const linked = links[component.id];
    const target = linked ?? byRole.get(roleOf(component.name));

    if (!target) {
      return { component, action: Proposal.Add };
    }

    return { component, action: Proposal.Link, target, suggestions: suggestMapping(component, target as ExistingComponent) };
  });
}
