const WEB_SCHEMES = new Set(['http:', 'https:']);
const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

export const SCORE_URL_HINT = 'score needs a public web address like https://example.com';

export function scoreUrlOf(raw: string): string | null {
  const text = raw.trim();
  if (!text) {
    return null;
  }

  try {
    const url = new URL(SCHEME.test(text) ? text : `https://${text}`);

    return WEB_SCHEMES.has(url.protocol) && url.hostname.includes('.') ? url.href : null;
  } catch {
    return null;
  }
}
