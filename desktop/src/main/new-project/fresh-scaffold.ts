import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { projectName } from '../../../../cli/lib/scaffold/compose';
import { scaffoldProject, type Progress, type ScaffoldAsk, type Scaffolded, type ScaffoldPorts } from '../../../../cli/lib/scaffold/scaffold';
import { Stack } from '../../../../cli/lib/scaffold/stacks';
import { Framework } from '../../../../packages/home-ui/src/new-project/model';

export const STACK_OF: Record<Framework, Stack> = {
  [Framework.ReactVite]: Stack.ReactVite,
  [Framework.Next]: Stack.Next,
  [Framework.SvelteKit]: Stack.SvelteKit,
  [Framework.Vue]: Stack.VueVite,
  [Framework.Astro]: Stack.Astro,
  [Framework.Nuxt]: Stack.Nuxt
};

export const CANCELLED = 'cancelled';

export const targetOf = (parent: string, name: string) => join(parent, projectName(name).slug);

const clear = async (dir: string, existed: boolean) => {
  if (!existed) {
    await rm(dir, { recursive: true, force: true });

    return;
  }
  const names = await readdir(dir).catch(() => []);
  await Promise.all(names.map((name) => rm(join(dir, name), { recursive: true, force: true })));
};

export async function freshScaffold(ask: ScaffoldAsk, ports: ScaffoldPorts, signal: AbortSignal, progress: Progress): Promise<Scaffolded> {
  const dir = targetOf(ask.parent, ask.name);
  if (await ports.occupied(dir)) {
    return { ok: false, reason: `${dir} already has files. Pick another name or folder.` };
  }
  const existed = existsSync(dir);
  const made = await scaffoldProject(ask, ports, progress);
  if (made.ok && !signal.aborted) {
    return made;
  }
  await clear(dir, existed);

  return signal.aborted ? { ok: false, reason: CANCELLED } : made;
}
