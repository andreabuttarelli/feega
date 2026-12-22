const FAMILY_CHARS = /[^A-Za-z0-9 _.-]/g;
const ID_CHARS = /[^A-Za-z0-9]/g;
const SAFE_URL = /^[A-Za-z0-9/._~:?#&=%+@!,-]+$/;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const WEB_URL = /^https?:\/\//i;
const MAX_FAMILY = 64;

export function numberOf(value: unknown): number {
  const n = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;

  return Number.isFinite(n) ? n : 0;
}

export function fontFamilyOf(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value.replace(FAMILY_CHARS, '').replace(/\s+/g, ' ').trim().slice(0, MAX_FAMILY);
}

export const idOf = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value).replace(ID_CHARS, '') : '');

export function urlOf(value: unknown): string {
  if (typeof value !== 'string' || !SAFE_URL.test(value)) {
    return '';
  }

  return SCHEME.test(value) && !WEB_URL.test(value) ? '' : value;
}
