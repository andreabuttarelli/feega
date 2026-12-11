import type { Collection } from './types';

const LOCALE_SEGMENT = /^[a-z]{2}(-[A-Za-z]{2})?$/;
const PREFERRED = 'en';
const SLOT = '{locale}';

type Slot = { template: string; code: string };

function slotsOf(dir: string): Slot[] {
  const parts = dir.split('/');

  return parts.flatMap((part, at) => (LOCALE_SEGMENT.test(part) ? [{ template: parts.map((one, i) => (i === at ? SLOT : one)).join('/'), code: part }] : []));
}

const byCode = (a: { code: string }, b: { code: string }): number => (a.code === PREFERRED ? -1 : b.code === PREFERRED ? 1 : a.code.localeCompare(b.code));

export function mergeLocales(found: Collection[]): Collection[] {
  const groups = new Map<string, Collection[]>();
  for (const one of found) {
    for (const { template } of slotsOf(one.dir)) {
      groups.set(`${one.tool}:${template}`, [...(groups.get(`${one.tool}:${template}`) ?? []), one]);
    }
  }

  const merged = new Set<Collection>();
  const out: Collection[] = [];
  for (const one of found) {
    if (merged.has(one)) {
      continue;
    }
    const key = slotsOf(one.dir).map(({ template }) => `${one.tool}:${template}`).find((k) => (groups.get(k) ?? []).length > 1);
    if (!key) {
      out.push(one);
      continue;
    }
    const members = groups.get(key)!;
    members.forEach((member) => merged.add(member));
    const locales = members.map((member) => ({ code: slotsOf(member.dir).find((slot) => key.endsWith(slot.template))!.code, dir: member.dir })).sort(byCode);
    const primary = members.find((member) => member.dir === locales[0].dir)!;
    out.push({ ...primary, locales });
  }

  return out;
}
