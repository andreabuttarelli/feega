import { LinkKind } from '../host/route-links';
import type { SnapAnchor } from './canvas-snaps';
import type { LinkSite } from './flows';

const MAX_TAG_LINES = 6;
const SOURCE = /^(.*):(\d+):(\d+)$/;

type Placed = { anchor: SnapAnchor; line: number; col: number };

const before = (one: Placed, link: LinkSite) => one.line < link.line || (one.line === link.line && one.col <= link.col);

function placed(anchor: SnapAnchor, file: string): Placed | null {
  const match = anchor.src.match(SOURCE);
  if (!match || match[1] !== file || anchor.w <= 0 || anchor.h <= 0) {
    return null;
  }

  return { anchor, line: Number(match[2]), col: Number(match[3]) };
}

const later = (a: Placed, b: Placed) => (a.line === b.line ? a.col > b.col : a.line > b.line);

export function anchorOf(link: LinkSite, anchors: SnapAnchor[]): SnapAnchor | null {
  if (link.kind !== LinkKind.Attribute) {
    return null;
  }
  const above = anchors.map((anchor) => placed(anchor, link.file)).filter((one): one is Placed => one !== null && before(one, link) && link.line - one.line <= MAX_TAG_LINES);
  const nearest = above.reduce<Placed | null>((best, one) => (best === null || later(one, best) ? one : best), null);

  return nearest?.anchor ?? null;
}
