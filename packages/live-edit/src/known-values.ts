const FAMILY_CHARS = /[^\p{L}\p{N}\p{M} _.+()-]/gu;
const ID_CHARS = /[^A-Za-z0-9]/g;
const URL_UNSAFE = /[^A-Za-z0-9/._~:?#&=%+@!,;-]/g;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const WEB_URL = /^https?:\/\//i;
const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]/i;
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

const percent = (char: string) => [...new TextEncoder().encode(char)].map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join('');

export function urlOf(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  const url = value.trim();
  const allowed = !SCHEME.test(url) || WEB_URL.test(url) || IMAGE_DATA_URL.test(url);

  return allowed ? url.replace(URL_UNSAFE, percent) : '';
}
