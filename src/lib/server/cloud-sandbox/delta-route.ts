import { DeltaRefusal, deltaOf, type DeltaSource, type TreeEntry } from './delta';
import { redeemTicket, TicketRefusal } from './tarball-ticket';
import type { TarballDeps } from './tarball-route';

export type DeltaRouteDeps = TarballDeps;

enum Http {
  Ok = 200,
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  TooLarge = 413,
  BadGateway = 502
}

const REPO = /^[a-z0-9-]+\/(?!\.{1,2}$)[a-z0-9_.-]+$/i;
const SHA = /^[0-9a-f]{6,64}$/;
const API = 'https://api.github.com';
const BEARER = /^Bearer (\S+)$/;
const GITHUB_HEADERS = { 'x-github-api-version': '2022-11-28' };
const JSON_ACCEPT = 'application/vnd.github+json';
const RAW_ACCEPT = 'application/vnd.github.raw+json';

const STATUS: Record<TicketRefusal, Http> = {
  [TicketRefusal.Missing]: Http.Unauthorized,
  [TicketRefusal.Unknown]: Http.Unauthorized,
  [TicketRefusal.Used]: Http.Unauthorized,
  [TicketRefusal.Expired]: Http.Unauthorized,
  [TicketRefusal.OtherRepo]: Http.Forbidden,
  [TicketRefusal.OtherSha]: Http.Forbidden
};

const REFUSAL_STATUS: Record<DeltaRefusal, Http> = {
  [DeltaRefusal.TooLarge]: Http.TooLarge,
  [DeltaRefusal.Unavailable]: Http.BadGateway
};

const fail = (status: Http, error: string) => Response.json({ error }, { status });

export function githubSource(send: typeof fetch, token: string, repo: string): DeltaSource {
  const get = (path: string, accept: string) => send(`${API}/repos/${repo}/${path}`, { headers: { ...GITHUB_HEADERS, accept, authorization: `Bearer ${token}` } });

  return {
    tree: async (sha) => {
      const answer = await get(`git/trees/${sha}?recursive=1`, JSON_ACCEPT);
      if (!answer.ok) {
        return null;
      }

      const body = (await answer.json()) as { tree: TreeEntry[]; truncated: boolean };

      return { entries: body.tree, truncated: body.truncated };
    },
    blob: async (sha) => {
      const answer = await get(`git/blobs/${sha}`, RAW_ACCEPT);

      return answer.ok ? new Uint8Array(await answer.arrayBuffer()) : null;
    }
  };
}

export async function deltaHandler(request: Request, { store, tokenOf, send, nowMs }: DeltaRouteDeps): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const repo = query.get('repo') ?? '';
  const from = query.get('from') ?? '';
  const to = query.get('to') ?? '';
  if (!REPO.test(repo) || !SHA.test(from) || !SHA.test(to)) {
    return fail(Http.BadRequest, 'invalid_delta');
  }

  const ticket = request.headers.get('authorization')?.match(BEARER)?.[1] ?? null;
  const redeemed = await redeemTicket({ store, token: ticket, repo, sha: to, nowMs: nowMs() });
  if (!redeemed.ok) {
    return fail(STATUS[redeemed.refusal], redeemed.refusal);
  }

  const token = await tokenOf(redeemed.orgId);
  if (!token) {
    return fail(Http.BadGateway, 'github_not_connected');
  }

  const delta = await deltaOf(githubSource(send, token, repo), from, to);
  if (typeof delta === 'string') {
    return fail(REFUSAL_STATUS[delta], delta);
  }

  return Response.json(delta, { status: Http.Ok, headers: { 'cache-control': 'no-store' } });
}
