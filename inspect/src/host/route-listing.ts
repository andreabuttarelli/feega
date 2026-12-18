import { Kind, matchRoute, segmentsOf } from '../route-match';
import { linksOf } from './route-links';

const HOME = '/';

export function parentOf(route: string): string {
  const segments = segmentsOf(route);
  const firstDynamic = segments.findIndex((segment) => segment.kind !== Kind.Static);
  const fixed = segments.slice(0, firstDynamic === -1 ? segments.length : firstDynamic);

  return fixed.length === 0 ? HOME : `/${fixed.map((segment) => segment.name).join('/')}`;
}

export const listingPaths = (route: string, html: string): string[] => linksOf(html).filter((path) => matchRoute(route, path) !== null);
