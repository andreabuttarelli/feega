import { LinkKind } from '../host/route-links';
import type { SnapAnchor } from './canvas-snaps';
import type { LinkSite } from './flows';

const MAX_TAG_LINES = 6;
const SOURCE = /^(.*):(\d+):(\d+)$/;
const TRAILING_SLASH = /\/$/;
const LOCALE_PREFIX = /^\/[a-z]{2}(-[A-Za-z]{2})?(?=\/|$)/;
const HOME = '/';

type Placed = { anchor: SnapAnchor; line: number; col: number };

const before = (one: Placed, link: LinkSite) => one.line < link.line || (one.line === link.line && one.col <= link.col);

const sameFile = (found: string, wanted: string) => found === wanted || found.endsWith(`/${wanted}`);

function placed(anchor: SnapAnchor, file: string): Placed | null {
  const match = anchor.src.match(SOURCE);
  if (!match || !sameFile(match[1], file) || anchor.w <= 0 || anchor.h <= 0) {
    return null;
  }

  return { anchor, line: Number(match[2]), col: Number(match[3]) };
}

const later = (a: Placed, b: Placed) => (a.line === b.line ? a.col > b.col : a.line > b.line);

const plain = (path: string) => path.replace(TRAILING_SLASH, '') || HOME;

const goesTo = (anchor: SnapAnchor, path: string) => anchor.href !== undefined && [plain(anchor.href), plain(anchor.href.replace(LOCALE_PREFIX, ''))].includes(plain(path));

const topmost = (found: SnapAnchor[]) => found.reduce<SnapAnchor | null>((best, one) => (best === null || one.y < best.y ? one : best), null);

export function anchorOf(link: LinkSite, anchors: SnapAnchor[]): SnapAnchor | null {
  if (link.kind !== LinkKind.Attribute) {
    return null;
  }
  const above = anchors.map((anchor) => placed(anchor, link.file)).filter((one): one is Placed => one !== null && before(one, link) && link.line - one.line <= MAX_TAG_LINES);
  const nearest = above.reduce<Placed | null>((best, one) => (best === null || later(one, best) ? one : best), null);

  return nearest?.anchor ?? topmost(anchors.filter((anchor) => anchor.w > 0 && anchor.h > 0 && goesTo(anchor, link.path)));
}
