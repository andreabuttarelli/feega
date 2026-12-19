import { join } from 'node:path';
import { Layout, type Workspace } from '../workspace-model';

export type BriefProject = { name: string; path: string; framework: string; root: string; url: string | null; current: boolean };

export type BriefInput = { layout: Layout; projects: BriefProject[]; hosts: Record<string, string> };

export const WORKTREE_TOOL = 'feega_worktree';

const LAYOUT_NOTE: Record<Layout, string> = {
  [Layout.Monorepo]: 'monorepo: one repo holds every project, so your checkout already covers all of them.',
  [Layout.Siblings]: `siblings: each project is its own git repo. Your checkout is the current project's. Read the others at their roots. To change another project, call ${WORKTREE_TOOL} with its path and edit the files there: Feega offers each worktree for review.`
};

const projectLine = ({ name, path, framework, root, url, current }: BriefProject): string => {
  const bits = [`- ${name} (${path}, ${framework}) ${root}`, url ?? 'not running'];
  if (current) {
    bits.push('current');
  }

  return bits.join(' · ');
};

export function workspaceBrief({ layout, projects, hosts }: BriefInput): string {
  const hostLines = Object.entries(hosts).map(([host, path]) => `${host} → ${path}`);
  const hostsBlock = hostLines.length ? [`hosts (production host → project):`, ...hostLines.map((line) => `- ${line}`)] : [];

  return [`Feega workspace, ${LAYOUT_NOTE[layout]}`, 'Projects:', ...projects.map(projectLine), ...hostsBlock].join('\n');
}

export const rootsOf = (found: Workspace | null, folder: string, root: string): string[] => (found ? found.projects.map(({ path }) => join(folder, path)) : [root]);

export type BriefAsk = { folder: string; app: string | null; dir: string; urlOf: (path: string) => Promise<string | null> };

const homeOf = (layout: Layout, { folder, app, dir }: BriefAsk): string => {
  if (layout === Layout.Siblings || app === null || !dir.endsWith(app)) {
    return folder;
  }

  return dir.slice(0, dir.length - app.length);
};

export async function briefOf(found: Workspace | null, ask: BriefAsk): Promise<string | null> {
  if (!found) {
    return null;
  }

  const home = homeOf(found.layout, ask);
  const projects = await Promise.all(
    found.projects.map(async ({ name, path, framework }) => {
      const current = path === ask.app;

      return { name, path, framework, root: current ? ask.dir : join(home, path), url: await ask.urlOf(path), current };
    })
  );

  return workspaceBrief({ layout: found.layout, projects, hosts: found.hosts });
}

export function projectRootOf(found: Workspace | null, folder: string, wanted: string): string | null {
  const match = found?.projects.find(({ name, path }) => wanted === path || wanted === join(folder, path) || wanted.toLowerCase() === name.toLowerCase());

  return match ? join(folder, match.path) : null;
}
