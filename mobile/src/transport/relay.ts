import { plainName } from './computer-names';
import type { OwnerDevice } from './owner-claim';
import type { Authed, PhoneAuth } from './phone-auth';

export enum HostKind {
  Own = 'own',
  Cloud = 'cloud'
}

export type Host = { id: string; name: string; kind: HostKind; online: boolean; projectId: string | null; lastSeenAt: string | null; platform: string | null };

export type PhoneTarget = { auth: PhoneAuth; done: (authed: Authed, url: string) => void };

export type SocketTarget = { url: string; alternates?: string[]; headers?: Record<string, string>; acks?: boolean; seal?: { hostKey: string; hostId: string }; phone?: PhoneTarget; owner?: { grant: string; device?: OwnerDevice; claimed?: (deviceId: string | null) => void } };

type Reply = { ok: boolean; status: number; headers: Headers; json: () => Promise<any> };

export type Send = (url: string, init: { method?: string; headers: Record<string, string>; redirect?: 'manual'; body?: string }) => Promise<Reply>;

export type Api = { base: string; token: string; send: Send };

export const SEND_LIMIT_MS = 10_000;

export const webFetch: Send = async (url, init) => {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), SEND_LIMIT_MS);

  try {
    return (await fetch(url, { ...init, signal: control.signal })) as unknown as Awaited<ReturnType<Send>>;
  } finally {
    clearTimeout(timer);
  }
};

const HOST_KIND: Record<string, HostKind> = { own: HostKind.Own, cloud: HostKind.Cloud };
const SOCKET_PATH = '/feega-host';
const HOST_KEY_PARAM = 'hk';
const NO_COOKIE = 'The relay did not accept the ticket.';
const SECURE_TO_SOCKET: Record<string, string> = { 'https:': 'wss:', 'http:': 'ws:' };

const authorized = (api: Api) => ({ authorization: `Bearer ${api.token}` });

export async function listHosts(api: Api): Promise<Host[]> {
  const reply = await api.send(`${api.base}/api/v1/hosts`, { method: 'GET', headers: authorized(api) });
  const { machines } = await reply.json();

  return machines.map((row: any) => ({ id: row.id, name: plainName(row.name), kind: HOST_KIND[row.kind] ?? HostKind.Own, online: row.online, projectId: row.projectId ?? null, lastSeenAt: row.lastSeenAt ?? null, platform: row.platform ?? null }));
}

export async function attachHost(api: Api, id: string): Promise<{ url: string; ownerGrant: string | null }> {
  const reply = await api.send(`${api.base}/api/v1/hosts/${id}/attach`, { method: 'POST', headers: authorized(api) });
  const { url, ownerGrant } = await reply.json();

  return { url, ownerGrant: typeof ownerGrant === 'string' ? ownerGrant : null };
}

export async function relayLinkOf(authUrl: string, send: Send, ownerGrant: string | null = null): Promise<SocketTarget> {
  const reply = await send(authUrl, { method: 'GET', headers: {}, redirect: 'manual' });
  const cookie = reply.headers.get('set-cookie')?.split(';')[0];
  if (!cookie) {
    throw new Error(NO_COOKIE);
  }

  const origin = new URL(authUrl);

  const hostKey = new URLSearchParams(origin.hash.replace(/^#/, '')).get(HOST_KEY_PARAM);

  return { url: `${SECURE_TO_SOCKET[origin.protocol]}//${origin.host}${SOCKET_PATH}`, headers: { cookie }, seal: hostKey ? { hostKey, hostId: origin.host.split('.')[0] } : undefined, ...(ownerGrant && { owner: { grant: ownerGrant } }) };
}
