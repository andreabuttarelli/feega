import type { Api } from './transport/relay';

export enum Home {
  Computer = 'computer',
  Cloud = 'cloud'
}

export type ProjectRow = { id: string; name: string; repo?: string | null; framework: string | null; activity: string; usedAt: number; by: string | null; where: Home; live: boolean };

type Entry = {
  id: string;
  name: string;
  framework: string | null;
  repo?: string | null;
  lastOpenedAt: string;
  lastEditedAt: string | null;
  lastEditedBy: { name: string } | null;
  presence: unknown[];
  sandbox: string | null;
};

const MINUTE_MS = 60_000;
const HOUR_MIN = 60;
const DAY_MIN = 24 * HOUR_MIN;

export function agoOf(now: number, iso: string): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / MINUTE_MS);
  if (minutes < 1) {
    return 'now';
  }

  if (minutes < HOUR_MIN) {
    return `${minutes}m`;
  }

  return minutes < DAY_MIN ? `${Math.floor(minutes / HOUR_MIN)}h` : `${Math.floor(minutes / DAY_MIN)}d`;
}

const latest = (entry: Entry): string => (entry.lastEditedAt && entry.lastEditedAt > entry.lastOpenedAt ? entry.lastEditedAt : entry.lastOpenedAt);

export const homeOf = (entries: Entry[], now: number): ProjectRow[] =>
  entries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    framework: entry.framework,
    repo: entry.repo ?? null,
    activity: agoOf(now, latest(entry)),
    usedAt: Date.parse(latest(entry)),
    by: entry.lastEditedBy?.name ?? null,
    where: entry.sandbox === null ? Home.Computer : Home.Cloud,
    live: entry.presence.length > 0
  }));

export const projectOfHost = (host: { projectId: string | null }, projects: { id: string; name: string }[]): string | null =>
  projects.find((project) => project.id === host.projectId)?.name ?? null;

export const LIST_TIMEOUT_MS = 15_000;

function timeout(): { expired: Promise<never>; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('projects: timed out')), LIST_TIMEOUT_MS);
  });

  return { expired, stop: () => clearTimeout(timer) };
}

export const NOT_SIGNED_IN = 'Sign in to see your projects.';

export enum EmptyAction {
  Retry = 'retry',
  SignIn = 'sign-in'
}

export const emptyActionOf = (note: string): EmptyAction => (note === NOT_SIGNED_IN ? EmptyAction.SignIn : EmptyAction.Retry);

export const noteOf =(error: Error, online: boolean): string => {
  if (error.message === NOT_SIGNED_IN) {
    return NOT_SIGNED_IN;
  }

  return online ? 'Could not load projects.' : 'No network.';
};

export async function listProjects(api: Api | null, now: number = Date.now()): Promise<ProjectRow[]> {
  if (!api) {
    throw new Error(NOT_SIGNED_IN);
  }

  const limit = timeout();

  try {
    const reply = await Promise.race([api.send(`${api.base}/api/v1/projects`, { method: 'GET', headers: { authorization: `Bearer ${api.token}` } }), limit.expired]);
    if (!reply.ok) {
      throw new Error(`projects: ${reply.status}`);
    }

    const { projects } = await Promise.race([reply.json(), limit.expired]);

    return homeOf(projects, now);
  } finally {
    limit.stop();
  }
}
