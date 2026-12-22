import { NavTargetKind, type Nav, type NavPin, type NavTarget } from '../host/nav/nav-spec';

export type KnownTargets = { views: string[]; tables: string[]; pages: string[] };

const LISTS: Record<NavTargetKind, keyof KnownTargets> = {
  [NavTargetKind.View]: 'views',
  [NavTargetKind.Table]: 'tables',
  [NavTargetKind.Page]: 'pages'
};

const same = (a: NavTarget, b: NavTarget) => a.kind === b.kind && a.id === b.id;

export const livePins = (nav: Nav, known: KnownTargets): NavPin[] => nav.pins.filter((p) => known[LISTS[p.target.kind]].includes(p.target.id));

export function dropPin(nav: Nav, dragged: NavTarget, onto: NavTarget): Nav {
  const from = nav.pins.findIndex((p) => same(p.target, dragged));
  const to = nav.pins.findIndex((p) => same(p.target, onto));
  if (from < 0 || to < 0 || from === to) {
    return nav;
  }
  const rest = nav.pins.filter((_, index) => index !== from);
  const at = rest.findIndex((p) => same(p.target, onto));
  const place = from < to ? at + 1 : at;

  return { ...nav, pins: [...rest.slice(0, place), nav.pins[from], ...rest.slice(place)] };
}

export const unpinned = (nav: Nav, target: NavTarget): Nav => ({ ...nav, pins: nav.pins.filter((p) => !same(p.target, target)) });
