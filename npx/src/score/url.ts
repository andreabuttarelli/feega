const WEB_SCHEMES = new Set(['http:', 'https:']);
const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i;

export const SCORE_URL_HINT = 'score needs a web address like https://example.com or http://localhost:5173';

const withScheme = (text: string): string => (SCHEME.test(text) ? text : `${LOCAL_HOST.test(text) ? 'http' : 'https'}://${text}`);

export function scoreUrlOf(raw: string): string | null {
  const text = raw.trim();
  if (!text) {
    return null;
  }

  try {
    const url = new URL(withScheme(text));
    const named = url.hostname.includes('.') || url.hostname === 'localhost';

    return WEB_SCHEMES.has(url.protocol) && named ? url.href : null;
  } catch {
    return null;
  }
}
