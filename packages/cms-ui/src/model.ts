import type { Field } from '@feega/site-text/fields';
import { Verdict } from '@feega/site-text/match';
import { flat } from '@feega/site-text/flat';
import { FieldType } from '../../../inspect/src/host/content/field-types';
import type { ChangedField } from '../../../inspect/src/host/content/content-state';
import { PageStatus } from '../../../inspect/src/host/content/page-status';
import type { PageEntry } from '../../../inspect/src/webview/content-pages';
import { pageTitle } from '../../../inspect/src/webview/page-title';
import { FormKind, Patch, type FormItem, type FormSection } from '../../../inspect/src/webview/page-form';

export type Drafts = Record<string, string>;

const LONG_TEXT = 60;
const SECTION = 'Texts';
const LABEL = 'Text';

export function itemsOf(fields: Field[], drafts: Drafts): FormItem[] {
  return fields.map((field) => {
    const locked = field.verdict === Verdict.Locked;

    return { key: field.id, at: field.id, tag: 'p', section: SECTION, label: LABEL, kind: field.text.length > LONG_TEXT ? FormKind.Long : FormKind.Short, value: drafts[field.id] ?? field.text, locked, patch: locked ? Patch.None : Patch.Text };
  });
}

export const sectionsOf = (items: FormItem[]): FormSection[] => (items.length ? [{ title: SECTION, items }] : []);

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
    flat(value) === member.text ? delete next[member.id] : (next[member.id] = value);
  }

  return next;
}

export function changesOf(fields: Field[], drafts: Drafts): ChangedField[] {
  const seen = new Set<string>();

  return fields.flatMap((field) => {
    const now = drafts[field.id];
    if (now === undefined || seen.has(field.text)) {
      return [];
    }
    seen.add(field.text);

    return [{ id: field.id, label: LABEL, group: field.text.slice(0, LONG_TEXT), type: FieldType.Text, file: field.places[0]?.file ?? '', was: field.text, now }];
  });
}

export function dotsOf(drafted: Set<string>, sent: Set<string>): Record<string, PageStatus> {
  const published = [...sent].filter((route) => !drafted.has(route)).map((route) => [route, PageStatus.Published]);

  return Object.fromEntries([...published, ...[...drafted].map((route) => [route, PageStatus.Draft])]);
}

export const entriesOf = (routes: string[], here: string): PageEntry[] => routes.map((route) => ({ route, title: pageTitle(route), current: route === here, open: route }));
