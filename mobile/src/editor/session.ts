import type { Api } from '../transport/relay';

const SESSION_PATH = '/api/v1/mobile/session';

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

export async function openEditorSession(api: Api, hostId: string): Promise<EditorSession> {
  let reply;
  try {
    reply = await api.send(`${api.base}${SESSION_PATH}`, { method: 'POST', headers: { authorization: `Bearer ${api.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ host: hostId }) });
  } catch {
    return { ok: false, failure: SessionFailure.Offline };
  }

  if (reply.status >= 400 && reply.status < 500) {
    return { ok: false, failure: SessionFailure.Refused };
  }

  const body = (await reply.json().catch(() => ({}))) as { url?: unknown; editorOrigin?: unknown };
  const url = originOf(body.url) ? String(body.url) : null;
  const editorOrigin = originOf(body.editorOrigin);

  return reply.ok && url && editorOrigin ? { ok: true, url, editorOrigin } : { ok: false, failure: SessionFailure.Server };
}
