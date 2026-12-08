export enum HostPolicy {
  PublicOnly = 'public-only',
  AnyHost = 'any-host'
}

export enum Want {
  Html = 'html',
  Xml = 'xml'
}

const ACCEPTED: Record<Want, RegExp> = { [Want.Html]: /text\/html|application\/xhtml/, [Want.Xml]: /xml|text\/plain/ };

export type Fetch = (url: URL | string, init?: RequestInit) => Promise<Response>;

export type Live = { ok: true; html: string } | { ok: false; error: string };

const MAX_BYTES = 2_000_000;
const MAX_HOPS = 3;
const TIMEOUT_MS = 8000;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const PRIVATE_V4 = [/^10\./, /^127\./, /^0\./, /^192\.168\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./];
const PRIVATE_NAME = /^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i;
const ROUTE = /^\/(?![/\\])[^\s\\]*$/;

export const policyOf = (env: Record<string, string | undefined>): HostPolicy => (env.FEEGA_STUDIO_ALLOW_PRIVATE_SITES === '1' ? HostPolicy.AnyHost : HostPolicy.PublicOnly);

export function isPublicHost(host: string): boolean {
  const bare = host.replace(/:\d+$/, '');
  const ipv6 = bare.startsWith('[');

  return !ipv6 && !PRIVATE_NAME.test(bare) && !PRIVATE_V4.some((range) => range.test(bare));
}

const fail = (error: string): Live => ({ ok: false, error });

async function bodyOf(response: Response, want: Want): Promise<Live> {
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !ACCEPTED[want].test(type)) {
    return fail(`The site answered ${response.status} ${type}`.trim());
  }
  const text = await response.text();

  return text.length > MAX_BYTES ? fail('The page is too large to preview') : { ok: true, html: text };
}

export async function fetchLive(origin: string, route: string, policy: HostPolicy, send: Fetch = fetch, want: Want = Want.Html): Promise<Live> {
  const base = new URL(origin);
  if (!ROUTE.test(route)) {
    return fail('Invalid page route');
  }
  if (policy === HostPolicy.PublicOnly && !isPublicHost(base.host)) {
    return fail('This site address is not reachable from Feega');
  }
  let url = new URL(route, base);
  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    let response: Response;
    try {
      response = await send(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: want === Want.Html ? 'text/html' : 'application/xml', 'user-agent': 'FeegaStudio/1.0' } });
    } catch {
      return fail('Cannot reach the site');
    }
    if (!REDIRECTS.has(response.status)) {
      return bodyOf(response, want);
    }
    url = new URL(response.headers.get('location') ?? '/', url);
    if (url.origin !== base.origin) {
      return fail('The site redirects to another address');
    }
  }

  return fail('Too many redirects');
}

const BASE = /<base\b[^>]*>/gi;
const CSP_META = /<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi;
const HEAD_OPEN = /<head\b[^>]*>/i;

export function previewHtml(html: string, origin: string, route: string, runtime: string): string {
  const inject = `<base href="${new URL(route, origin).href}"><script src="${runtime}"></script>`;
  const cleaned = html.replace(BASE, '').replace(CSP_META, '');

  return HEAD_OPEN.test(cleaned) ? cleaned.replace(HEAD_OPEN, (head) => `${head}${inject}`) : `${inject}${cleaned}`;
}
