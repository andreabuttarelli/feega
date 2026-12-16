import { APPS, App } from './onboarding-colleagues';
import type { AppsView } from '../host/apps-view';

export enum Link {
  Missing = 'missing',
  Linked = 'linked'
}

export enum Cta {
  Connect = 'connect',
  Manage = 'manage'
}

export const LINKS: Record<Link, { status: string; cta: string; act: Cta }> = {
  [Link.Missing]: { status: 'Not connected', cta: 'Connect', act: Cta.Connect },
  [Link.Linked]: { status: 'Connected', cta: 'Manage', act: Cta.Manage }
};

export type CardView = { toolkit: string; name: string; path: string | null; fill: string; link: Link };

export function cardOf(app: { label: string; toolkit: string }, apps: AppsView | null): CardView {
  const mark = APPS[app.toolkit as App];
  const linked = apps?.toolkits.some((each) => each.slug === app.toolkit && each.connected) ?? false;

  return { toolkit: app.toolkit, name: app.label, path: mark?.path ?? null, fill: mark?.fill ?? 'currentColor', link: linked ? Link.Linked : Link.Missing };
}
