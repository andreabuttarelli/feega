import type { ProjectRow } from '../projects';
import { isAway } from '../transport/away';
import type { Thread } from '../transport/types';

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

type Held = Pick<Thread, 'id' | 'project' | 'updatedAt'>;

export function hostOfProject(project: string, threads: Held[], computers: { id: string; online: boolean }[]): string {
  const own = threads.filter((thread) => thread.project === project && !isAway(thread.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  for (const thread of own) {
    const holder = computers.find((one) => one.online && thread.id.startsWith(`${one.id}|`));
    if (holder) {
      return holder.id;
    }
  }

  return '';
}
