import type { Seen } from '../messages';
import { Editability } from '../host/content/editability';
import type { Probe } from '../host/content/agency-types';
import type { FieldView } from '../host/content/content-state';
import { Input } from '../host/content/field-types';
import { OutlineKind, outlineKey, type OutlineItem } from './content-outline';

export enum FormKind {
  Short = 'short',
  Long = 'long',
  Image = 'image',
  Video = 'video',
  Template = 'template'
}

export enum Patch {
  Text = 'text',
  Format = 'format',
  None = 'none'
}

export enum Lock {
  Open = 'open',
  Held = 'held',
  Code = 'code'
}

export enum Viewer {
  Developer = 'developer',
  Client = 'client'
}

export type Access = { viewer: Viewer; held: Set<string> };

const DEVELOPER: Access = { viewer: Viewer.Developer, held: new Set() };

const CLOSED_FOR: Record<Viewer, Set<Lock>> = {
  [Viewer.Developer]: new Set([Lock.Code]),
  [Viewer.Client]: new Set([Lock.Code, Lock.Held])
};

export type FormSibling = { locale: string; text: string; route: string; value: string };

export type OtherLanguage = { locale: string; value: string };

export type Sibling = FormSibling | OtherLanguage;

export type FormItem = { locale?: string; siblings?: Sibling[]; row?: string; field?: string; key: string; at: string; tag: string; section: string; label: string; kind: FormKind; value: string; lock: Lock; locked: boolean; lockNote?: string; source?: string; patch: Patch; alt?: string; choices?: string[] };

export type FormSection = { title: string; items: FormItem[] };

type Look = { label: string; kind: FormKind };

const LOOK: Record<string, Look> = {
  h1: { label: 'Title', kind: FormKind.Short },
  h2: { label: 'Heading', kind: FormKind.Short },
  h3: { label: 'Heading', kind: FormKind.Short },
  h4: { label: 'Heading', kind: FormKind.Short },
  h5: { label: 'Heading', kind: FormKind.Short },
  h6: { label: 'Heading', kind: FormKind.Short },
  p: { label: 'Paragraph', kind: FormKind.Long },
  blockquote: { label: 'Quote', kind: FormKind.Long },
  a: { label: 'Button or link', kind: FormKind.Short },
  button: { label: 'Button or link', kind: FormKind.Short },
  img: { label: 'Image', kind: FormKind.Image },
  video: { label: 'Video', kind: FormKind.Video }
};

const FALLBACK: Look = { label: 'Text', kind: FormKind.Short };
const UNTITLED = 'Top of the page';
const FIELD = new Set([Editability.Text, Editability.Media, Editability.CodeText, Editability.CodeMedia, Editability.Formatted]);

const ENTITY = /&(#\d+|\w+);/g;
const MEDIA = new Set([FormKind.Image, FormKind.Video]);

const HIDDEN_BY: ((seen: Seen) => boolean)[] = [
  (seen) => seen.display === 'none',
  (seen) => seen.visibility === 'hidden' || seen.visibility === 'collapse',
  (seen) => seen.display !== 'contents' && (seen.width === 0 || seen.height === 0),
  (seen) => seen.ariaHidden
];

export const shownOf = (seen: Seen | undefined): boolean => seen === undefined || !HIDDEN_BY.some((hidden) => hidden(seen));

export function formItems(outline: OutlineItem[], probes: Record<string, Probe>, access: Access = DEVELOPER): FormItem[] {
  const items: FormItem[] = [];
  let section = UNTITLED;

  const seen = new Set<string>();

  for (const each of outline) {
    const found = probes[outlineKey(each)];
    if (!shownOf(each.seen)) {
      continue;
    }
    if (seen.has(outlineKey(each))) {
      continue;
    }
    seen.add(outlineKey(each));
    section = each.kind === OutlineKind.Heading ? (found?.text ?? each.label) : section;
    if (!found || !FIELD.has(found.editability) || (found.text !== undefined && found.text.replace(ENTITY, '').trim() === '')) {
      continue;
    }
    const rendered = each.seen;
    const look = LOOK[each.tag] ?? FALLBACK;
    const isMedia = MEDIA.has(look.kind);
    if (found.text === undefined && !isMedia && rendered && rendered.text === '') {
      continue;
    }
    const { translation, format } = found;
    const template = translation?.template === true;
    const kind = template ? FormKind.Template : format ? FormKind.Short : look.kind;
    const value = template ? translation!.value : isMedia ? (found.src ?? rendered?.src ?? '') : (found.text ?? rendered?.text ?? '');
    const literal = template || found.editability === Editability.Text || found.editability === Editability.Media;
    const lock = !literal ? Lock.Code : access.held.has(found.at) ? Lock.Held : Lock.Open;
    const locked = CLOSED_FOR[access.viewer].has(lock);

    items.push({ key: outlineKey(each), at: found.at, tag: each.tag, section, label: format?.description ?? look.label, kind, value, lock, locked, patch: locked ? Patch.None : format ? Patch.Format : Patch.Text, ...(translation && { locale: translation.locale, row: translation.row, ...(translation.siblings.length && { siblings: translation.siblings }) }), ...(found.alt !== undefined && { alt: found.alt }), ...(found.choices && { choices: found.choices }) });
  }

  return items;
}

export function sectionsOf(items: FormItem[]): FormSection[] {
  const sections: FormSection[] = [];

  for (const each of items) {
    const open = sections.at(-1);
    open?.title === each.section ? open.items.push(each) : sections.push({ title: each.section, items: [each] });
  }

  return sections;
}

const INPUT_KIND: Record<Input, FormKind> = { [Input.Line]: FormKind.Short, [Input.Url]: FormKind.Short, [Input.Area]: FormKind.Long, [Input.Image]: FormKind.Image };

const fileOf = (at: string) => at.replace(/:\d+:\d+$/, '');

export const fieldItems = (fields: FieldView[], onPage: (file: string) => boolean): FormItem[] =>
  fields
    .filter((f) => onPage(fileOf(f.at)))
    .map((f) => ({ field: f.id, key: f.id, at: f.at, tag: '', section: f.group, label: f.label, kind: INPUT_KIND[f.input], value: f.value, lock: Lock.Open, locked: false, patch: f.input === Input.Url ? Patch.None : Patch.Text, ...(f.choices && { choices: f.choices }) }));

export const CLIENT_LOCK_NOTE = 'Not editable';

const unlockLine = (item: FormItem) => `- ${item.at} (${item.label}: "${item.value.slice(0, 60)}")`;

export const unlockPrompt = (items: FormItem[]) =>
  `In Feega, the client should be able to edit these ${items.length} fields, but their text comes from code (an expression, a prop, a loop or formatted markup), so the CMS cannot write it:\n\n${items.map(unlockLine).join('\n')}\n\nMove each value into a place the CMS edits as plain content: a literal in the markup, a content or translation file, or a collection entry, keeping the page identical. Do not change the design. Tell me in two lines what you moved and where.`;
