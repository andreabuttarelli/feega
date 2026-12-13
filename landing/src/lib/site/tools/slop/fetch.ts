import { assertPublic, assertWebUrl, CheckError, Refusal, type GuardOptions, type Resolver } from './guard';

export type RawResponse = { readonly status: number; readonly headers: Readonly<Record<string, string>>; readonly body: string };

export type Fetcher = (url: URL, signal: AbortSignal) => Promise<RawResponse>;

export type FetchDeps = { readonly fetcher: Fetcher; readonly resolve: Resolver; readonly signal: AbortSignal; readonly guard?: GuardOptions };

export type Fetched = { readonly url: string; readonly body: string };

const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const HTML_TYPE = /^(text\/html|application\/xhtml\+xml)\b/i;
const TEXT_TYPE = /^text\//i;

const nextUrl = (from: URL, location: string): URL => {
  try {
    return new URL(location, from);
  } catch {
    throw new CheckError(Refusal.BadUrl, 'The page redirects to an address that cannot be read.');
  }
};

export async function fetchFollowing(start: URL, deps: FetchDeps, kind: 'html' | 'css'): Promise<Fetched> {
  let url = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertWebUrl(url, deps.guard);
    await assertPublic(url, deps.resolve, deps.guard);
    const response = await deps.fetcher(url, deps.signal);

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.location;
      if (!location) {
        throw new CheckError(Refusal.BadStatus, 'The page redirects without saying where.');
      }

      url = nextUrl(url, location);
      continue;
    }

    if (response.status < 200 || response.status >= 300) {
      throw new CheckError(Refusal.BadStatus, `The page answered with status ${response.status}.`);
    }

    const type = response.headers['content-type'] ?? '';
    const accepted = kind === 'html' ? !type || HTML_TYPE.test(type) : !type || TEXT_TYPE.test(type);

    if (!accepted) {
      throw new CheckError(Refusal.NotHtml, kind === 'html' ? 'That address is not a web page.' : 'Not a stylesheet.');
    }

    return { url: url.href, body: response.body };
  }

  throw new CheckError(Refusal.TooManyRedirects, 'The page redirects too many times.');
}
