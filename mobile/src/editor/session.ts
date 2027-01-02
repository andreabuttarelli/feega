import type { Api } from '../transport/relay';

const SESSION_PATH = '/api/v1/mobile/session';
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const CONFLICT = 409;
const OUTDATED = 'editor_not_allowed';
const REMOVED = 'device_refused';
const REFUSALS: ReadonlySet<number> = new Set([UNAUTHORIZED, FORBIDDEN]);

const attachPath = (hostId: string): string => `/api/v1/hosts/${encodeURIComponent(hostId)}/attach`;

export enum SessionFailure {
  Offline = 'offline',
  Refused = 'refused',
  Outdated = 'outdated',
  Removed = 'removed',
  Ended = 'ended',
  Server = 'server'
}

const REFUSED_AS: Record<string, SessionFailure> = { [OUTDATED]: SessionFailure.Outdated, [REMOVED]: SessionFailure.Removed };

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

async function relayTicket(api: Api, hostId: string, device?: string): Promise<EditorSession> {
  let reply;
  try {
    reply = await api.send(`${api.base}${attachPath(hostId)}`, { method: 'POST', headers: headersOf(api), body: JSON.stringify({ device }) });
  } catch {
    return { ok: false, failure: SessionFailure.Offline };
  }

  const body = (await reply.json().catch(() => ({}))) as { url?: unknown };
  const origin = originOf(body.url);

  return reply.ok && origin ? { ok: true, url: String(body.url), editorOrigin: origin } : { ok: false, failure: SessionFailure.Server };
}

export async function openEditorSession(api: Api, hostId: string, device?: string): Promise<EditorSession> {
  const opened = await oneTimeLink(api, { host: hostId, device });

  return !opened.ok && opened.failure === SessionFailure.Server ? relayTicket(api, hostId, device) : opened;
}

export const openCloudSession = (api: Api, sid: string): Promise<EditorSession> => oneTimeLink(api, { sid });

async function oneTimeLink(api: Api, target: { host: string; device?: string } | { sid: string }): Promise<EditorSession> {
  let reply;
  try {
    reply = await api.send(`${api.base}${SESSION_PATH}`, { method: 'POST', headers: headersOf(api), body: JSON.stringify(target) });
  } catch {
    return { ok: false, failure: SessionFailure.Offline };
  }

  if (REFUSALS.has(reply.status)) {
    const { error } = (await reply.json().catch(() => ({}))) as { error?: unknown };

    return { ok: false, failure: REFUSED_AS[String(error)] ?? SessionFailure.Refused };
  }

  if (reply.status === CONFLICT) {
    return { ok: false, failure: SessionFailure.Ended };
  }

  const body = (await reply.json().catch(() => ({}))) as { url?: unknown; editorOrigin?: unknown };
  const url = originOf(body.url) ? String(body.url) : null;
  const editorOrigin = originOf(body.editorOrigin);

  return reply.ok && url && editorOrigin ? { ok: true, url, editorOrigin } : { ok: false, failure: SessionFailure.Server };
}
