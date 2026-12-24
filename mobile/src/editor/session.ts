import type { Api } from '../transport/relay';

const SESSION_PATH = '/api/v1/mobile/session';
const CLIENT_ERROR_FROM = 400;
const SERVER_ERROR_FROM = 500;
const CONFLICT = 409;

const attachPath = (hostId: string): string => `/api/v1/hosts/${encodeURIComponent(hostId)}/attach`;

export enum SessionFailure {
  Offline = 'offline',
  Refused = 'refused',
  Server = 'server'
}

export type EditorSession = { ok: true; url: string; editorOrigin: string } | { ok: false; failure: SessionFailure };

const originOf = (text: unknown): string | null => {
  try {
    const url = new URL(String(text));

    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
};

export const allowedOrigins = (apiBase: string, editorOrigin: string): string[] => [new URL(apiBase).origin, editorOrigin];

const headersOf = (api: Api) => ({ authorization: `Bearer ${api.token}`, 'content-type': 'application/json' });

async function relayTicket(api: Api, hostId: string): Promise<EditorSession> {
  let reply;
  try {
    reply = await api.send(`${api.base}${attachPath(hostId)}`, { method: 'POST', headers: headersOf(api), body: '{}' });
  } catch {
    return { ok: false, failure: SessionFailure.Offline };
  }

  const body = (await reply.json().catch(() => ({}))) as { url?: unknown };
  const origin = originOf(body.url);

  return reply.ok && origin ? { ok: true, url: String(body.url), editorOrigin: origin } : { ok: false, failure: SessionFailure.Server };
}

export async function openEditorSession(api: Api, hostId: string): Promise<EditorSession> {
  const opened = await oneTimeLink(api, { host: hostId });

  return !opened.ok && opened.failure === SessionFailure.Server ? relayTicket(api, hostId) : opened;
}

export const openCloudSession = (api: Api, sid: string): Promise<EditorSession> => oneTimeLink(api, { sid });

async function oneTimeLink(api: Api, target: { host: string } | { sid: string }): Promise<EditorSession> {
  let reply;
  try {
    reply = await api.send(`${api.base}${SESSION_PATH}`, { method: 'POST', headers: headersOf(api), body: JSON.stringify(target) });
  } catch {
    return { ok: false, failure: SessionFailure.Offline };
  }

  if (reply.status >= CLIENT_ERROR_FROM && reply.status < SERVER_ERROR_FROM && reply.status !== CONFLICT) {
    return { ok: false, failure: SessionFailure.Refused };
  }

  const body = (await reply.json().catch(() => ({}))) as { url?: unknown; editorOrigin?: unknown };
  const url = originOf(body.url) ? String(body.url) : null;
  const editorOrigin = originOf(body.editorOrigin);

  return reply.ok && url && editorOrigin ? { ok: true, url, editorOrigin } : { ok: false, failure: SessionFailure.Server };
}
