import type { HomeComputer, HomeComputerProject } from '../../../inspect/src/webview/home/home-bridge';

export enum ComputerOpen {
  Refused = 'refused',
  Unavailable = 'unavailable'
}

export type ComputerLink = { ok: true; url: string; editorOrigin: string } | { ok: false; reason: ComputerOpen };

export type AccountComputers = () => Promise<HomeComputer[] | null>;

type ListDeps = { base: string; token: () => Promise<string | null>; ownId?: () => Promise<string | null>; fetch?: typeof fetch; timeoutMs?: number };
type OpenDeps = { base: string; token: () => Promise<string | null>; hostId: string; project?: string; fetch?: typeof fetch; timeoutMs?: number };

type Machine = { id?: unknown; name?: unknown; kind?: unknown; online?: unknown; isOwner?: unknown; paired?: unknown; lastSeenAt?: unknown; projects?: unknown };

const HOSTS_PATH = '/api/v1/hosts';
const SESSION_PATH = '/api/v1/mobile/session';
const DEFAULT_LIMIT_MS = 10_000;
const PROJECTS_MAX = 50;
const PROJECT_NAME_MAX = 120;
const PROJECT_KEY = /^[0-9a-f]{16}$/;
const REFUSED_STATUS: ReadonlySet<number> = new Set([403, 409, 410]);
const REFUSALS: ReadonlySet<string> = new Set(['remote_off', 'not_paired', 'not_shared', 'editor_not_allowed', 'host_offline', 'removed_from_host', 'session_forbidden', 'owner_only', 'invalid_project']);

const NETWORK_ENDING = /\.(home|local|lan)$/i;

const shownName = (name: string): string => name.replace(NETWORK_ENDING, '');

const projectOf = (raw: unknown): HomeComputerProject | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const { key, name, open } = raw as Record<string, unknown>;

  return typeof key === 'string' && PROJECT_KEY.test(key) && typeof name === 'string' && name.length > 0 && name.length <= PROJECT_NAME_MAX && typeof open === 'boolean' ? { key, name, open } : null;
};

const projectsOf = (raw: unknown): HomeComputerProject[] | undefined => {
  if (!Array.isArray(raw)) {
    return undefined;
  }

  return raw
    .flatMap((one) => projectOf(one) ?? [])
    .slice(0, PROJECTS_MAX);
};

const webUrl = (value: unknown): string | null => {
  try {
    const url = new URL(String(value));

    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
};

const webOrigin = (value: unknown): string | null => {
  const parsed = webUrl(value);

  return parsed ? new URL(parsed).origin : null;
};

export function httpAccountComputers({ base, token, ownId = async () => null, fetch: send = fetch, timeoutMs = DEFAULT_LIMIT_MS }: ListDeps): AccountComputers {
  return async () => {
    const bearer = await token();
    if (!bearer) {
      return null;
    }

    try {
      const response = await send(`${base}${HOSTS_PATH}`, { headers: { authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) {
        return null;
      }
      const { machines } = (await response.json()) as { machines?: unknown };
      const rows = (Array.isArray(machines) ? machines : []) as Machine[];
      const mine = await ownId();

      return rows.flatMap((one) => {
        if (one.isOwner !== true || one.kind !== 'own' || one.paired !== true || typeof one.id !== 'string' || typeof one.name !== 'string' || one.id === mine) {
          return [];
        }
        const projects = projectsOf(one.projects);

        return [{ id: one.id, name: shownName(one.name), online: one.online === true, ...(typeof one.lastSeenAt === 'string' && { lastSeenAt: one.lastSeenAt }), ...(projects !== undefined && { projects }) }];
      });
    } catch {
      return null;
    }
  };
}

export async function openComputerSession({ base, token, hostId, project, fetch: send = fetch, timeoutMs = DEFAULT_LIMIT_MS }: OpenDeps): Promise<ComputerLink> {
  const bearer = await token();
  if (!bearer) {
    return { ok: false, reason: ComputerOpen.Unavailable };
  }

  try {
    const response = await send(`${base}${SESSION_PATH}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
      body: JSON.stringify({ host: hostId, ...(project && { project }) }),
      signal: AbortSignal.timeout(timeoutMs)
    });
    const body = (await response.json().catch(() => ({}))) as { url?: unknown; editorOrigin?: unknown; error?: unknown };
    if (!response.ok) {
      return { ok: false, reason: REFUSED_STATUS.has(response.status) || REFUSALS.has(String(body.error ?? '')) ? ComputerOpen.Refused : ComputerOpen.Unavailable };
    }

    const url = webUrl(body.url);
    const editorOrigin = webOrigin(body.editorOrigin);

    return url && editorOrigin ? { ok: true, url, editorOrigin } : { ok: false, reason: ComputerOpen.Unavailable };
  } catch {
    return { ok: false, reason: ComputerOpen.Unavailable };
  }
}
