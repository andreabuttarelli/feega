import { parseLink } from '../../../packages/boards/src/kinds';
import { ItemKind } from '../../../packages/boards/src/model';

const REMOTE = /^https:\/\//i;
const LOCAL_IMAGE = /!(?=\[[^\]]*\]\((?!https:\/\/))/g;
const BREAK = '\u2060';
const HELD_IMAGE = new RegExp(`!${BREAK}+`, 'g');

const linkShown = (content: string): string => {
  const link = parseLink(content);

  return link ? JSON.stringify({ ...link, image: REMOTE.test(link.image) ? link.image : '' }) : '';
};

const SHOWN: Partial<Record<ItemKind, (raw: string) => string>> = {
  [ItemKind.Doc]: (raw) => raw.replace(LOCAL_IMAGE, `!${BREAK}`),
  [ItemKind.Link]: linkShown
};

export const shownOf = (kind: ItemKind, raw: string): string => SHOWN[kind]?.(raw) ?? raw;

export const rawOf = (kind: ItemKind, shown: string): string => (kind === ItemKind.Doc ? shown.replace(HELD_IMAGE, '!') : shown);
