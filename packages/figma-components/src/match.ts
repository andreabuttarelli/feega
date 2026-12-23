import type { ComponentRef } from './emit-shared';
import type { Links } from './links';
import { pascal } from './safe';
import type { DesignComponent } from './tree';

export enum Proposal {
  Link = 'link',
  Add = 'add'
}

export type Match = { component: DesignComponent; action: Proposal; target?: ComponentRef };

const ROLE_ALIASES: Record<string, string> = { btn: 'button', cta: 'button', ctabutton: 'button', textfield: 'input', textinput: 'input', checkboxinput: 'checkbox' };

const lastSegment = (name: string) => name.split('/').pop() ?? name;

export function roleOf(name: string): string {
  const flat = pascal(lastSegment(name), '').toLowerCase().replace(/s$/, '');

  return ROLE_ALIASES[flat] ?? flat;
}

export function matchComponents(components: DesignComponent[], existing: ComponentRef[], links: Links): Match[] {
  const byRole = new Map(existing.map((ref) => [roleOf(ref.name), ref]));

  return components.map((component) => {
    const linked = links[component.id];
    const target = linked ?? byRole.get(roleOf(component.name));

    return target ? { component, action: Proposal.Link, target } : { component, action: Proposal.Add };
  });
}
