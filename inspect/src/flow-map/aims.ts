import { LinkKind } from '../host/route-links';
import { anchorOf } from '../webview/flow-anchors';
import { Goes, type Aim, type Way } from './rings';
import { EdgeKind, type MapEdge } from './types';

const TRAILING_SLASH = /\/$/;
const LOCALE_PREFIX = /^\/[a-z]{2}(-[A-Za-z]{2})?(?=\/|$)/;
const QUERY = /[?#].*$/;
const FAR_COLUMN = 9999;

const plain = (path: string) => path.replace(QUERY, '').replace(TRAILING_SLASH, '') || '/';

const SEGMENT_PARAM = /^\[.*\]$/;
const ESCAPED = /[.*+?^${}()|\\]/g;

const patternOf = (route: string) => new RegExp(`^${route.split('/').map((part) => (SEGMENT_PARAM.test(part) ? '[^/]+' : part.replace(ESCAPED, '\\$&'))).join('/')}$`);

const STAYS: Aim = { goes: Goes.Stays, edge: null, to: null };

export function aimsOf(route: string, ways: Way[], edges: MapEdge[], routes: string[]): Map<Way, Aim> {
  const own = edges.filter((edge) => edge.from === route && edge.kind !== EdgeKind.Redirect);
  const patterns = routes.map((one) => ({ route: one, test: patternOf(one) }));
  const aims = new Map<Way, Aim>();

  for (const edge of own) {
    const way = anchorOf({ file: edge.file, line: edge.line, col: FAR_COLUMN, kind: LinkKind.Attribute, path: edge.path }, ways);
    if (way && !aims.has(way as Way)) {
      aims.set(way as Way, { goes: Goes.Screen, edge: edge.id, to: edge.to });
    }
  }
  for (const way of ways) {
    if (aims.has(way)) {
      continue;
    }
    if (way.hash) {
      aims.set(way, { goes: Goes.Anchor, edge: null, to: null });
      continue;
    }
    if (way.outside) {
      aims.set(way, { goes: Goes.Outside, edge: null, to: way.outside });
      continue;
    }
    const path = way.href === undefined ? null : plain(way.href);
    const stripped = path === null ? null : plain(path.replace(LOCALE_PREFIX, ''));
    const edge = own.find((one) => path !== null && [plain(one.path)].some((target) => target === path || target === stripped));
    const screen = edge ? edge.to : path === null ? null : (patterns.find((one) => one.test.test(path) || one.test.test(stripped!))?.route ?? null);
    aims.set(way, screen === null ? STAYS : { goes: Goes.Screen, edge: edge?.id ?? null, to: screen });
  }

  return aims;
}
