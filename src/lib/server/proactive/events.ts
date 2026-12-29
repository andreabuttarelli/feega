import { createHash } from 'node:crypto';
import { assignedTo, contentOf } from '../../../../inspect/src/host/events/app-event';
import type { Heard } from '../app-events/event-handler';
import { configKeyOf } from '../app-events/store';
import type { ProactiveStore, Project } from './store';

function onComputer(project: Project, { held, hosted }: Heard): boolean {
  const owners = assignedTo(project.assignments, { app: held.toolkit, event: held.slug });

  return owners.length > 0 && owners.every((one) => hosted.includes(one.routine));
}

export async function hearEvent(store: ProactiveStore, heard: Heard): Promise<number> {
  const { held, payload, dedupe, at } = heard;
  const listening = (await store.projects()).filter(
    (project) =>
      project.orgId === held.orgId &&
      !onComputer(project, heard) &&
      project.watches.some((one) => one.toolkit === held.toolkit && one.slug === held.slug && configKeyOf(one.config) === held.configKey)
  );
  const key = createHash('sha256').update(dedupe).digest('hex');

  for (const project of listening) {
    await store.addEvent(held.orgId, { key, projectId: project.projectId, app: held.toolkit, event: held.slug, at, content: contentOf(held.slug, payload) });
  }

  return listening.length;
}
