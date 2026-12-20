import type { Api } from './transport/relay';

export enum Home {
  Computer = 'computer',
  Cloud = 'cloud'
}

export type ProjectRow = { id: string; name: string; framework: string | null; activity: string; by: string | null; where: Home; live: boolean };

type Entry = {
  id: string;
  name: string;
  framework: string | null;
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
    activity: agoOf(now, latest(entry)),
    by: entry.lastEditedBy?.name ?? null,
    where: entry.sandbox === null ? Home.Computer : Home.Cloud,
    live: entry.presence.length > 0
  }));

export const projectOfHost = (host: { projectId: string | null }, projects: { id: string; name: string }[]): string | null =>
  projects.find((project) => project.id === host.projectId)?.name ?? null;

export async function listProjects(api: Api, now: number = Date.now()): Promise<ProjectRow[]> {
  const reply = await api.send(`${api.base}/api/v1/projects`, { method: 'GET', headers: { authorization: `Bearer ${api.token}` } });
  const { projects } = await reply.json();

  return homeOf(projects, now);
}
