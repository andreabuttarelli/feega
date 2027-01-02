import { PROOF_HEADER } from '../../../packages/share-protocol/src/host-proof';
import { OwnerReply, type OwnerAnswer, type OwnerAsk } from '../../../inspect/src/host/share/owner-device';

export enum Reply {
  Token = 'token',
  Waiting = 'waiting',
  RemoteOff = 'remote_off',
  Revoked = 'revoked',
  Refused = 'refused',
  Unreachable = 'unreachable'
}

export type PairBody = { name: string; publicKey: string; platform: string; version: string };

export type PairReply = { id: string; code: string } | { refused: string };

export type HostProject = { key: string; name: string; open: boolean };

export type TokenBody = { version: string; platform: string; projects?: HostProject[] };

export type TokenReply = { reply: Reply.Token; token: string; origin: string } | { reply: Exclude<Reply, Reply.Token> };

export type Access = { remote?: boolean; shared?: boolean };

export type HostApi = {
  pair: (bearer: string, body: PairBody) => Promise<PairReply>;
  confirm: (bearer: string, code: string) => Promise<boolean>;
  access: (bearer: string, id: string, access: Access) => Promise<boolean>;
  token: (id: string, proof: string, body: TokenBody) => Promise<TokenReply>;
  revoke: (bearer: string, id: string) => Promise<boolean>;
  owner: (id: string, proof: string, ask: OwnerAsk) => Promise<OwnerAnswer>;
  owns: (bearer: string, id: string) => Promise<boolean>;
};

enum Http {
  Ok = 200,
  Accepted = 202,
  Unauthorized = 401,
  Forbidden = 403,
  Gone = 410,
  ServerError = 500
}

const API_LIMIT_MS = 10_000;
const JSON_HEADERS = { 'content-type': 'application/json' };
const STATUS_REPLY: Record<number, Exclude<Reply, Reply.Token | Reply.Unreachable>> = {
  [Http.Accepted]: Reply.Waiting,
  [Http.Forbidden]: Reply.RemoteOff,
  [Http.Gone]: Reply.Revoked,
  [Http.Unauthorized]: Reply.Refused
};

const jsonOf = async (response: Response): Promise<Record<string, unknown>> => {
  const body = await response.json().catch(() => null);

  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
};

export function hostApi(web: string, request: typeof fetch, limitMs = API_LIMIT_MS): HostApi {
  const send = (url: string, init: RequestInit) => request(url, { ...init, signal: AbortSignal.timeout(limitMs) });

  const base = web.replace(/\/+$/, '');

  return {
    pair: async (bearer, body) => {
      const response = await send(`${base}/api/v1/me/hosts/pair`, { method: 'POST', headers: { ...JSON_HEADERS, authorization: `Bearer ${bearer}` }, body: JSON.stringify(body) });
      const parsed = await jsonOf(response);

      return response.ok && typeof parsed.id === 'string' && typeof parsed.code === 'string' ? { id: parsed.id, code: parsed.code } : { refused: String(parsed.error ?? response.status) };
    },
    confirm: async (bearer, code) => {
      const response = await send(`${base}/api/v1/me/hosts/pair/confirm`, { method: 'POST', headers: { ...JSON_HEADERS, authorization: `Bearer ${bearer}` }, body: JSON.stringify({ code, remote: true }) });

      return response.ok;
    },
    access: async (bearer, id, access) => {
      const response = await send(`${base}/api/v1/me/hosts/${id}`, { method: 'PATCH', headers: { ...JSON_HEADERS, authorization: `Bearer ${bearer}` }, body: JSON.stringify(access) });

      return response.ok;
    },
    token: async (id, proof, body) => {
      try {
        const response = await send(`${base}/api/v1/hosts/${id}/token`, { method: 'POST', headers: { ...JSON_HEADERS, [PROOF_HEADER]: proof }, body: JSON.stringify(body) });
        const parsed = await jsonOf(response);
        if (response.status === Http.Ok && typeof parsed.token === 'string' && typeof parsed.origin === 'string') {
          return { reply: Reply.Token, token: parsed.token, origin: parsed.origin };
        }

        return { reply: STATUS_REPLY[response.status] ?? Reply.Unreachable };
      } catch {
        return { reply: Reply.Unreachable };
      }
    },
    revoke: async (bearer, id) => {
      const response = await send(`${base}/api/v1/me/hosts/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${bearer}` } });

      return response.ok;
    },
    owns: async (bearer, id) => {
      try {
        const response = await send(`${base}/api/v1/hosts`, { method: 'GET', headers: { authorization: `Bearer ${bearer}` } });
        const { machines } = await jsonOf(response);

        return response.ok && Array.isArray(machines) && machines.some((machine) => machine.id === id && machine.isOwner === true);
      } catch {
        return false;
      }
    },
    owner: async (id, proof, ask) => {
      try {
        const response = await send(`${base}/api/v1/hosts/${id}/owner`, { method: 'POST', headers: { ...JSON_HEADERS, [PROOF_HEADER]: proof }, body: JSON.stringify(ask) });
        if (response.status >= Http.ServerError) {
          return { reply: OwnerReply.Unreachable };
        }

        const parsed = await jsonOf(response);
        if (response.status !== Http.Ok || typeof parsed.userId !== 'string') {
          return { reply: OwnerReply.Refused };
        }

        return { reply: OwnerReply.Owner, userId: parsed.userId, ...(typeof parsed.grantId === 'string' && { grantId: parsed.grantId }) };
      } catch {
        return { reply: OwnerReply.Unreachable };
      }
    }
  };
}
