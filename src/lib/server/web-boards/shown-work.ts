import { sandboxDeps } from '$lib/server/cloud-sandbox/deps';
import type { Deps } from '$lib/server/cloud-sandbox/service';
import type { TeamProject } from '$lib/server/cloud/project-access';
import type { Snapshot } from '$lib/server/mcp/ports';
import { Editing } from '$lib/web-boards/types';
import { openInCloud } from './owned';
import { hasWork, workOf } from './work';
import { snapshotOver } from './work-files';

export type Shown = { snapshot: Snapshot; how: Editing };

export async function shownWork(project: TeamProject, branch: Snapshot, deps: Deps | null = sandboxDeps()): Promise<Shown> {
  try {
    const gh = await deps?.github?.(project.orgId);
    if (!deps?.saved || !gh || !project.repo) {
      return { snapshot: branch, how: Editing.Off };
    }

    const saved = await deps.saved.get(project.id);
    const how = (await openInCloud(deps, project, saved)) ? Editing.InCloud : Editing.Here;
    if (!hasWork(saved)) {
      return { snapshot: branch, how };
    }
    const work = await workOf({ gh, copies: deps.copies, saved, branch, project: { ...project, repo: project.repo } });

    return { snapshot: snapshotOver(work.files, work.bytes), how };
  } catch (error) {
    console.error(JSON.stringify({ event: 'web_boards_work_unread', projectId: project.id, reason: error instanceof Error ? error.message : 'unknown' }));

    return { snapshot: branch, how: Editing.Off };
  }
}
