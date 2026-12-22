import type { Field } from '@feega/site-text/fields';
import { Verdict } from '@feega/site-text/match';
import { flat } from '@feega/site-text/flat';
import { FieldType } from '../../../inspect/src/host/content/field-types';
import type { ChangedField } from '../../../inspect/src/host/content/content-state';
import { PageStatus } from '../../../inspect/src/host/content/page-status';
import type { PageEntry } from '../../../inspect/src/webview/content-pages';
import { pageTitle } from '../../../inspect/src/webview/page-title';
import { FormKind, Lock, Patch, type FormItem, type FormSection } from '../../../inspect/src/webview/page-form';

export type Drafts = Record<string, string>;

export type Remote = { route?: string; original: string; text: string; by: string; at: string; status?: string };

const PUBLISHED = 'published';

export const WAITING_FOR_SITE = 'Published, waiting for the site to update';

const LONG_TEXT = 60;
const SECTION = 'Texts';
const LABEL = 'Text';

const siblingValue = (remote: Remote[], route: string, text: string) => remote.find((draft) => draft.route === route && draft.original === text && draft.status !== PUBLISHED)?.text ?? text;

export const isPending = (draft: Remote) => draft.status !== PUBLISHED;

export const rebased = (field: Field, text: string): Field => (field.template === undefined ? { ...field, text } : { ...field, template: text });

export function itemsOf(fields: Field[], drafts: Drafts, remote: Remote[] = [], all: Remote[] = remote): FormItem[] {
  return fields.map((field) => {
    const locked = field.verdict === Verdict.Locked;
    const waiting = locked && remote.some((draft) => draft.status === PUBLISHED && draft.original === field.text);

    return { key: field.id, at: field.id, tag: 'p', section: field.section ?? SECTION, label: field.label ?? LABEL, kind: field.template !== undefined ? FormKind.Template : field.text.length > LONG_TEXT ? FormKind.Long : FormKind.Short, value: drafts[field.id] ?? field.template ?? field.text, lock: locked ? Lock.Code : Lock.Open, locked, ...(field.locale && { locale: field.locale }), ...(field.siblings?.length && { siblings: field.siblings.map((sibling) => ({ locale: sibling.locale, text: sibling.text, route: sibling.route, value: siblingValue(all, sibling.route, sibling.text) })) }), ...(waiting && { lockNote: WAITING_FOR_SITE }), patch: locked ? Patch.None : Patch.Text };
  });
}

export function sectionsOf(items: FormItem[]): FormSection[] {
  const titles = [...new Set(items.map((item) => item.section))];

  return titles.map((title) => ({ title, items: items.filter((item) => item.section === title) }));
}

export function groupOf(fields: Field[], id: string): Field[] {
  const field = fields.find((candidate) => candidate.id === id);
  if (!field || field.verdict === Verdict.Locked) {
    return [];
  }

  return field.verdict === Verdict.Shared ? fields.filter((other) => other.verdict === Verdict.Shared && other.text === field.text) : [field];
}

export function setDraft(fields: Field[], drafts: Drafts, id: string, value: string): Drafts {
  const next = { ...drafts };
  for (const member of groupOf(fields, id)) {
    flat(value) === (member.template ?? member.text) ? delete next[member.id] : (next[member.id] = value);
  }

  return next;
}

export function savesOf() {
  const counts = new Map<string, number>();
  let started = 0;

  return {
    start(ids: string[]) {
      ids.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
      started++;
    },
    done(ids: string[]) {
      ids.forEach((id) => ((counts.get(id) ?? 1) > 1 ? counts.set(id, counts.get(id)! - 1) : counts.delete(id)));
    },
    ids: (): Set<string> => new Set(counts.keys()),
    busy: (): boolean => counts.size > 0,
    mark: (): number => started,
    startedSince: (mark: number): boolean => started !== mark
  };
}

export function remoteDrafts(fields: Field[], local: Drafts, remote: Remote[], busy: Set<string>): Drafts {
  const next: Drafts = {};
  for (const field of fields) {
    const saved = remote.find((draft) => draft.original === field.text && draft.status !== PUBLISHED);
    if (busy.has(field.id)) {
      local[field.id] !== undefined && (next[field.id] = local[field.id]);
    } else if (saved && field.verdict !== Verdict.Locked) {
      next[field.id] = saved.text;
    }
  }

  return next;
}

export const publishedBy = (fields: Field[], remote: Remote[]): { id: string; text: string }[] =>
  fields.flatMap((field) => {
    const done = remote.find((draft) => draft.status === PUBLISHED && draft.original === field.text && draft.text !== field.text);

    return done ? [{ id: field.id, text: done.text }] : [];
  });

export function changesOf(fields: Field[], drafts: Drafts, remote: Remote[] = []): ChangedField[] {
  const seen = new Set<string>();

  return fields.flatMap((field) => {
    const now = drafts[field.id];
    if (now === undefined || seen.has(field.text)) {
      return [];
    }
    seen.add(field.text);
    const saved = remote.find((draft) => draft.original === field.text && draft.text === now && draft.status !== PUBLISHED);

    return [{ id: field.id, label: field.label ?? LABEL, group: field.text.slice(0, LONG_TEXT), type: FieldType.Text, file: field.places[0]?.file ?? '', was: field.template ?? field.text, now, ...(saved && { by: saved.by, time: Date.parse(saved.at) }) }];
  });
}

export function dotsOf(drafted: Set<string>, sent: Set<string>): Record<string, PageStatus> {
  const published = [...sent].filter((route) => !drafted.has(route)).map((route) => [route, PageStatus.Published]);

  return Object.fromEntries([...published, ...[...drafted].map((route) => [route, PageStatus.Draft])]);
}

export const entriesOf = (routes: string[], here: string, locales: string[] = []): PageEntry[] => routes.map((route) => ({ route, title: pageTitle(route, locales), current: route === here, open: route }));
