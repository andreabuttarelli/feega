import { flat } from './flat';
import { LOCK_COPY, LockReason, mapTexts, Verdict, type Mapping, type Place, type Source } from './match';
import type { Edit } from './apply';
import { localize, type Sibling } from './i18n-fields';

export type Field = { id: string; text: string; verdict: Verdict; places: Place[]; note: string; key?: string; locale?: string; template?: string; siblings?: Sibling[] };

const noteOf = (mapping: Mapping): string => {
  if (mapping.verdict === Verdict.Shared) {
    return `Used in ${mapping.places.length} places. Editing changes all of them`;
  }

  return mapping.verdict === Verdict.Locked ? LOCK_COPY[mapping.reason as LockReason] : '';
};

const placesOfMapping = (mapping: Mapping): Place[] => {
  if (mapping.verdict === Verdict.Shared) {
    return mapping.places;
  }

  return mapping.verdict === Verdict.Editable ? [{ file: mapping.file, occurrence: mapping.occurrence }] : [];
};

export type Options = { route?: string };

export function fieldsOf(texts: string[], files: Source[], { route }: Options = {}): Field[] {
  const fields = plainFields(texts, files);

  return route === undefined ? fields : localize(fields, files, route);
}

function plainFields(texts: string[], files: Source[]): Field[] {
  return mapTexts(files, texts).map((mapping, index) => ({ id: `f${index}`, text: mapping.text, verdict: mapping.verdict, places: placesOfMapping(mapping), note: noteOf(mapping) }));
}

export function editsOf(fields: Field[], drafts: Record<string, string>): Edit[] {
  const byPlace = new Map<string, Edit>();
  for (const field of fields) {
    const after = flat(drafts[field.id] ?? (field.template ?? field.text));
    if (after === (field.template ?? field.text)) {
      continue;
    }
    const before = field.template ?? field.text;
    for (const { file, occurrence } of field.places) {
      byPlace.set(`${file}|${before}|${occurrence}`, { file, before, after, occurrence, ...(field.key && { key: field.key }) });
    }
  }

  return [...byPlace.values()];
}
