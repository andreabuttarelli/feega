import type { ProjectRow } from '../projects';

export const TABLET_HOME = process.env.EXPO_PUBLIC_TABLET_HOME === '1';

export type Repository = { repo: string; project: ProjectRow };

export function repositoriesOf(projects: ProjectRow[]): Repository[] {
  const latest = new Map<string, ProjectRow>();
  for (const project of [...projects].sort((a, b) => b.usedAt - a.usedAt)) {
    if (project.repo && !latest.has(project.repo)) {
      latest.set(project.repo, project);
    }
  }

  return [...latest].map(([repo, project]) => ({ repo, project }));
}
