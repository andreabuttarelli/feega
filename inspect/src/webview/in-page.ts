import { MARK, type Source } from '../messages';
import { IN_PAGE_ATTR, pictureOf } from './mark-picture';
import { sourceText } from './page-bridge';

export type DrawingPage = { post: (message: Record<string, unknown>) => void; epoch: number; framed: boolean };

export type MarkTarget = { source: string; index: number } | { selector: string };

export type PageMark = { page: DrawingPage | null; id: string; at: MarkTarget; place: string; order: number; fill?: boolean; glide?: boolean };

export enum MarkOrder {
  Flash,
  Problem,
  Pick,
  Spacing,
  Size,
  Agent
}

export enum PickLook {
  Picked = 'picked',
  Aimed = 'aimed',
  Line = 'drop',
  Inside = 'drop box'
}

export const ON_ELEMENT = 'inset:0';

export const markAt = (pick: { source: Source; instanceIndex: number }): MarkTarget => ({ source: sourceText(pick.source), index: pick.instanceIndex });

const WATCHED = { attributes: true, childList: true, characterData: true, subtree: true };

const erase = ({ page, id }: PageMark) => page?.post({ type: MARK, id, picture: null });

export function inPage(node: HTMLElement, mark: PageMark) {
  let now = mark;
  let sent = '';

  function draw() {
    node.toggleAttribute(IN_PAGE_ATTR, now.page !== null);
    if (now.page === null) {
      return;
    }
    const { page, place, ...facts } = now;
    const message = { type: MARK, ...facts, picture: pictureOf(node, place) };
    const text = `${page.epoch}|${JSON.stringify(message)}`;
    if (text === sent) {
      return;
    }
    sent = text;
    page.post(message);
  }

  const changes = new MutationObserver(draw);
  changes.observe(node, WATCHED);
  draw();

  return {
    update(next: PageMark) {
      const left = now;
      now = next;
      if (left.page !== null && (next.page === null || next.id !== left.id)) {
        erase(left);
        sent = '';
      }
      draw();
    },

    destroy() {
      changes.disconnect();
      erase(now);
    }
  };
}
