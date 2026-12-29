import { RunKind, type Run } from './store';

const TITLES: Record<RunKind, (agent: string) => string> = {
  [RunKind.Work]: (agent) => `${agent} has something ready`,
  [RunKind.Tell]: (agent) => `${agent} has news`
};

export type AppName = (slug: string) => Promise<string>;

export async function namedOf(appName: AppName, wokeBy: string, apps: string[]): Promise<string> {
  const named = await Promise.all(wokeBy.split(', ').map((one) => (apps.includes(one) ? appName(one) : one)));

  return named.join(', ');
}

export const pushOf = (run: Run, url: string) => ({ title: TITLES[run.kind](run.agent), body: run.routineId && !run.content ? 'From a routine.' : `From ${run.wokeBy}.`, url });
