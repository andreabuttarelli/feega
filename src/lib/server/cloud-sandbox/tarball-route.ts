import { TicketRefusal, redeemTicket, type TicketStore } from './tarball-ticket';

enum Http {
  Ok = 200,
  Found = 302,
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  BadGateway = 502
}

export const STREAM_MAX_BYTES = 500_000_000;

const REPO = /^[a-z0-9-]+\/(?!\.{1,2}$)[a-z0-9_.-]+$/i;
const SHA = /^[0-9a-f]{6,64}$/;
const API = 'https://api.github.com';
const BEARER = /^Bearer (\S+)$/;
const GITHUB_HEADERS = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };

const STATUS: Record<TicketRefusal, Http> = {
  [TicketRefusal.Missing]: Http.Unauthorized,
  [TicketRefusal.Unknown]: Http.Unauthorized,
  [TicketRefusal.Used]: Http.Unauthorized,
  [TicketRefusal.Expired]: Http.Unauthorized,
  [TicketRefusal.OtherRepo]: Http.Forbidden,
  [TicketRefusal.OtherSha]: Http.Forbidden
};

export type TarballDeps = {
  store: TicketStore;
  tokenOf: (orgId: string) => Promise<string | null>;
  send: typeof fetch;
  nowMs: () => number;
};

const fail = (status: Http, error: string) => Response.json({ error }, { status });

export async function tarballHandler(request: Request, { store, tokenOf, send, nowMs }: TarballDeps): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const repo = query.get('repo') ?? '';
  const sha = query.get('sha') ?? '';
  if (!REPO.test(repo) || !SHA.test(sha)) {
    return fail(Http.BadRequest, 'invalid_archive');
  }

  const ticket = request.headers.get('authorization')?.match(BEARER)?.[1] ?? null;
  const redeemed = await redeemTicket({ store, token: ticket, repo, sha, nowMs: nowMs() });
  if (!redeemed.ok) {
    return fail(STATUS[redeemed.refusal], redeemed.refusal);
  }

  const token = await tokenOf(redeemed.orgId);
  if (!token) {
    return fail(Http.BadGateway, 'github_not_connected');
  }

  const link = await send(`${API}/repos/${repo}/tarball/${sha}`, { headers: { ...GITHUB_HEADERS, authorization: `Bearer ${token}` }, redirect: 'manual' });
  const location = link.headers.get('location');
  if (link.status !== Http.Found || !location) {
    return fail(Http.BadGateway, 'github_unavailable');
  }

  const archive = await send(location);
  if (!archive.ok || !archive.body) {
    return fail(Http.BadGateway, 'github_unavailable');
  }
  if (Number(archive.headers.get('content-length')) > STREAM_MAX_BYTES) {
    await archive.body.cancel();

    return new Response(null, { status: Http.Found, headers: { location } });
  }

  const length = archive.headers.get('content-length');

  return new Response(archive.body, { status: Http.Ok, headers: { 'content-type': 'application/gzip', 'cache-control': 'no-store', ...(length && { 'content-length': length }) } });
}
