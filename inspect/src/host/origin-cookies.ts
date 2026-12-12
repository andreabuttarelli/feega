const SECOND_MS = 1000;

export type OriginCookies = {
  header: (url: URL) => string;
  store: (setCookies: string[], url: URL) => void;
};

type Cookie = { name: string; value: string; path: string; expires: number | null };

const attributesOf = (parts: string[]) => Object.fromEntries(parts.map((part) => part.split('=')).map(([key, ...rest]) => [key.trim().toLowerCase(), rest.join('=').trim()]));

function parsed(line: string, url: URL, now: number): Cookie | null {
  const [pair, ...rest] = line.split(';');
  const at = pair.indexOf('=');
  if (at < 1) {
    return null;
  }
  const attributes = attributesOf(rest);
  const maxAge = attributes['max-age'] === undefined ? null : Number(attributes['max-age']);
  const date = attributes.expires ? Date.parse(attributes.expires) : null;
  const expires = maxAge !== null && Number.isFinite(maxAge) ? now + maxAge * SECOND_MS : date !== null && Number.isFinite(date) ? date : null;
  const directory = url.pathname.replace(/[^/]*$/, '') || '/';

  return { name: pair.slice(0, at).trim(), value: pair.slice(at + 1).trim(), path: attributes.path || directory, expires };
}

export function originCookies(clock: () => number = Date.now): OriginCookies {
  const cookies = new Map<string, Cookie>();
  const keyOf = (cookie: Cookie) => `${cookie.name}@${cookie.path}`;

  return {
    store(setCookies, url) {
      for (const line of setCookies) {
        const cookie = parsed(line, url, clock());
        if (!cookie) {
          continue;
        }
        if (cookie.expires !== null && cookie.expires <= clock()) {
          cookies.delete(keyOf(cookie));
          continue;
        }
        cookies.set(keyOf(cookie), cookie);
      }
    },
    header(url) {
      const live = [...cookies.values()].filter((cookie) => (cookie.expires === null || cookie.expires > clock()) && url.pathname.startsWith(cookie.path));

      return live.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
    }
  };
}
