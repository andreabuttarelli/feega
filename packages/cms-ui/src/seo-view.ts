import { SeoKey } from '@feega/site-text/seo/index';

export enum Hint {
  Empty = 'empty',
  Good = 'good',
  Long = 'long'
}

export const LIMITS: Partial<Record<SeoKey, number>> = { [SeoKey.Title]: 60, [SeoKey.Description]: 155 };

const ELLIPSIS = '…';
const UNTITLED = 'Untitled page';
const SEPARATOR = ' › ';

export function hintOf(key: SeoKey, value: string): { state: Hint; count: number; limit: number | null } {
  const limit = LIMITS[key] ?? null;
  const count = value.length;
  if (!count) {
    return { state: Hint.Empty, count, limit };
  }

  return { state: limit !== null && count > limit ? Hint.Long : Hint.Good, count, limit };
}

const cut = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}${ELLIPSIS}` : text);

export type Result = { site: string; crumb: string; title: string; description: string };

export function hostOf(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

export function resultOf(origin: string, route: string, title: string, description: string): Result {
  const host = hostOf(origin);
  const segments = route.split('/').filter(Boolean);

  return { site: host, crumb: [host, ...segments].join(SEPARATOR), title: cut(title || UNTITLED, LIMITS[SeoKey.Title]!), description: cut(description, LIMITS[SeoKey.Description]!) };
}

export type Card = { host: string; title: string; description: string; image: string };

export function addressOf(src: string, base: string): string {
  if (!src || /^(?:https?:|data:|blob:)/.test(src)) {
    return src;
  }

  return `${base.replace(/\/$/, '')}/${src.replace(/^\//, '')}`;
}

export function cardOf(origin: string, base: string, title: string, description: string, image: string): Card {
  return { host: hostOf(origin).toUpperCase(), title: title || UNTITLED, description, image: addressOf(image, base) };
}
