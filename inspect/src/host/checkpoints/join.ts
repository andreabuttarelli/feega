import type { Change } from '../file-edits';
import { Lang, Who, editTitle, plainTitle } from './titles';

export const JOIN_WINDOW_MS = 5 * 60 * 1000;

export type Entry = { id: string; title: string | null; who: Who; pages: string[]; files: string[]; at: number; ids: number[]; kind: string; selector?: string };

export type Source = { change: Change; who: Who; title?: string };

const MS = 1000;

const unique = (list: string[]) => [...new Set(list)];

const entryOf = ({ change, who, title }: Source, lang: Lang): Entry => ({
  id: `c${change.id}`,
  title: title ?? (who === Who.You ? editTitle({ prop: change.prop, value: change.value, was: change.was, selector: change.selector }, lang) : null),
  who,
  pages: change.page ? [change.page] : [],
  files: change.files,
  at: change.time * MS,
  ids: [change.id],
  kind: change.prop,
  selector: change.selector
});

const sameKind = (a: Entry, b: Entry) => a.who === Who.You && b.who === Who.You && ((a.selector !== undefined && a.selector === b.selector) || a.kind === b.kind);

export function joinChanges(sources: Source[], lang: Lang = Lang.En): Entry[] {
  const ordered = [...sources].sort((a, b) => a.change.time - b.change.time).map((one) => entryOf(one, lang));
  const out: Entry[] = [];
  for (const next of ordered) {
    const last = out.at(-1);
    if (!last || !sameKind(last, next) || next.at - last.at > JOIN_WINDOW_MS) {
      out.push(next);
      continue;
    }
    const alike = last.kind === next.kind && last.selector === next.selector;
    last.ids = [...last.ids, ...next.ids];
    last.files = unique([...last.files, ...next.files]);
    last.pages = unique([...last.pages, ...next.pages]);
    last.at = next.at;
    last.title = alike ? next.title : null;
    last.kind = alike ? last.kind : `${last.kind}+${next.kind}`;
  }

  return out;
}

export const needsWords = (entries: Entry[]): Entry[] => entries.filter((one) => one.title === null);

export const withPlainTitle = (entry: Entry, lang: Lang = Lang.En): Entry => ({ ...entry, title: entry.title ?? plainTitle(entry.pages, entry.files, lang) });
