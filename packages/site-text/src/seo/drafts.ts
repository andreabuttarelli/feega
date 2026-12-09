import { KEYS, SeoKey, type Changes } from './model';

const PREFIX = '\u0001seo:';

export const CLEARED = '\u0001cleared';

export const seoOriginal = (key: SeoKey): string => `${PREFIX}${key}`;

export const isSeoOriginal = (original: string): boolean => original.startsWith(PREFIX);

export const seoValueOf = (text: string): string => (text === CLEARED ? '' : text);

export const seoTextOf = (value: string): string => value || CLEARED;

export function seoChangesOf(drafts: { original: string; text: string }[]): Changes {
  const out: Changes = {};
  for (const key of KEYS) {
    const draft = drafts.find((one) => one.original === seoOriginal(key));
    draft && (out[key] = seoValueOf(draft.text));
  }

  return out;
}
