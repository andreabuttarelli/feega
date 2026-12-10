import { HomeAction, type HomeRow } from '../../../packages/home-ui/src/host';

export type Presence = { userId: string; name: string; surface: 'local' | 'cloud'; device: string | null; since: string };

export type AccountProject = {
  id: string;
  name: string;
  framework: string | null;
  repo: string | null;
  branch: string | null;
  lastOpenedAt: string;
  lastEditedAt: string | null;
  lastEditedBy: { id: string; name: string } | null;
  presence: Presence[];
  links: { live: number; viewers: number };
};

export type LocalRecent = { dir: string; name: string; framework: string; at: number; repo: string | null };

export { HomeAction, type HomeRow };

type HomeAsk = { recents: LocalRecent[]; projects: AccountProject[] | null; now: number };

const BROWSER_BASE = 'https://oh.feega.app/app/p/';
const SLUG_SEPARATOR = '--';
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const REMOTE = /github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i;

const slugOfRepo = (repo: string) => repo.replace('/', SLUG_SEPARATOR);

export function localMatch(recents: LocalRecent[], repo: string): LocalRecent | undefined {
  return recents.find((recent) => recent.repo === repo.toLowerCase());
}

export function repoOfRemote(remote: string): string | null {
  const match = REMOTE.exec(remote.trim());

  return match ? `${match[1]}/${match[2]}`.toLowerCase() : null;
}

const since = (at: number, now: number) => {
  const age = now - at;
  if (age < MINUTE_MS) {
    return 'just now';
  }
  if (age < HOUR_MS) {
    return `${Math.floor(age / MINUTE_MS)}m ago`;
  }
  if (age < DAY_MS) {
    return `${Math.floor(age / HOUR_MS)}h ago`;
  }
  return `${Math.floor(age / DAY_MS)}d ago`;
};

const presenceLine = (who: Presence) => (who.surface === 'local' ? `${who.name} · running on ${who.device ?? 'a device'}` : `${who.name} · editing in Cloud`);

export function presenceLines(project: AccountProject, now: number): string[] {
  const lines = project.presence.map(presenceLine);
  if (project.links.live > 0) {
    lines.push(`Live link · ${project.links.viewers} viewing`);
  }
  if (lines.length === 0 && project.lastEditedAt !== null && project.lastEditedBy) {
    lines.push(`Last edited ${since(Date.parse(project.lastEditedAt), now)} by ${project.lastEditedBy.name}`);
  }
  return lines;
}

const isActive = (project: AccountProject) => project.presence.length > 0 || project.links.live > 0;

const localRow = (recent: LocalRecent, match: AccountProject | undefined, now: number): HomeRow => ({
  name: recent.name,
  framework: recent.framework,
  dir: recent.dir,
  at: recent.at,
  projectId: match?.id ?? null,
  action: HomeAction.OpenLocal,
  browserUrl: null,
  cloneUrl: null,
  lines: match ? presenceLines(match, now) : [],
  active: match ? isActive(match) : false
});

const accountRow = (project: AccountProject, now: number): HomeRow => ({
  name: project.name,
  framework: project.framework ?? '',
  dir: null,
  at: project.lastEditedAt ? Date.parse(project.lastEditedAt) : 0,
  projectId: project.id,
  action: project.repo ? HomeAction.OpenInBrowser : HomeAction.PushToGitHub,
  browserUrl: project.repo ? `${BROWSER_BASE}${slugOfRepo(project.repo)}` : null,
  cloneUrl: project.repo ? `https://github.com/${project.repo}.git` : null,
  lines: presenceLines(project, now),
  active: isActive(project)
});

const byActivity = (a: HomeRow, b: HomeRow) => Number(b.active) - Number(a.active) || b.at - a.at;

export function homeRows({ recents, projects, now }: HomeAsk): HomeRow[] {
  const known = projects ?? [];
  const byRepo = new Map(known.filter((project) => project.repo).map((project) => [project.repo!.toLowerCase(), project]));
  const local = recents.map((recent) => localRow(recent, recent.repo ? byRepo.get(recent.repo) : undefined, now));
  const here = new Set(local.map((row) => row.projectId));
  const away = known.filter((project) => !here.has(project.id)).map((project) => accountRow(project, now));

  return [...local, ...away.sort(byActivity)];
}
