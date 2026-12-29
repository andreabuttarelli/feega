import { RunState, type ProactiveStore } from './store';

export async function readableApps(store: Pick<ProactiveStore, 'project' | 'open'>, projectId: string): Promise<string[] | null> {
  const project = await store.project(projectId);
  const working = project ? (await store.open(projectId)).some((one) => one.state === RunState.Running) : false;

  return project && working ? project.followed : null;
}
