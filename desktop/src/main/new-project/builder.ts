import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { projectName } from '../../../../cli/lib/scaffold/compose';
import { scaffoldProject, type ScaffoldPorts } from '../../../../cli/lib/scaffold/scaffold';
import { Stack } from '../../../../cli/lib/scaffold/stacks';
import { Step } from '../../../../cli/lib/scaffold/step';
import { Template } from '../../../../cli/lib/scaffold/templates';
import type { Catalog } from '../../../../packages/library/src/catalog';
import { writeFirstRequest } from '../../../../inspect/src/host/first-request';
import type { AcpId } from '../../../../inspect/src/host/ai/acp-agents';
import { BuildFailure, Framework, type BuildLine, type BuildPlan, type BuildResult, type Builder } from '../../../../packages/home-ui/src/new-project/model';
import { withDesign } from './design-files';
import { firstPagePrompt } from './first-page';

export type BuilderDeps = {
  catalog: () => Promise<Catalog>;
  ports: (signal: AbortSignal) => ScaffoldPorts;
  agent: () => AcpId | null;
  open: (dir: string) => void;
};

const STACK_OF: Record<Framework, Stack> = {
  [Framework.ReactVite]: Stack.ReactVite,
  [Framework.Next]: Stack.Next,
  [Framework.SvelteKit]: Stack.SvelteKit,
  [Framework.Vue]: Stack.VueVite,
  [Framework.Astro]: Stack.Astro,
  [Framework.Nuxt]: Stack.Nuxt
};

const STEPS = 4;

const SETTING_UP: BuildLine = { text: 'Setting up the project', detail: 'files, your design system as tokens, fonts', step: 1, steps: STEPS };

const INSTALLING = { text: 'Installing the packages', step: 2, steps: STEPS };

const OPENING: BuildLine = { text: 'Opening the editor', detail: 'your project is a tab now', step: 3, steps: STEPS };

const ASKING: BuildLine = { text: 'Asking your agent for the first page', detail: 'you can follow it in the chat', step: 4, steps: STEPS };

const failed = (reason: BuildFailure): BuildResult => ({ ok: false, reason });

const clear = async (dir: string, existed: boolean) => {
  if (!existed) {
    await rm(dir, { recursive: true, force: true });

    return;
  }
  const names = await readdir(dir).catch(() => []);
  await Promise.all(names.map((name) => rm(join(dir, name), { recursive: true, force: true })));
};

export const builder = ({ catalog, ports, agent, open }: BuilderDeps): Builder => ({
  build: async (plan: BuildPlan, onLine, signal) => {
    const connected = agent();
    if (connected === null) {
      return failed(BuildFailure.AgentGone);
    }
    const stack = STACK_OF[plan.framework];
    const dir = join(plan.folder, projectName(plan.name).slug);
    const base = ports(signal);
    if (await base.occupied(dir)) {
      return failed(BuildFailure.FolderExists);
    }
    const existed = existsSync(dir);
    const designed: ScaffoldPorts = { ...base, write: (target, files) => base.write(target, withDesign(stack, plan.look, files)) };
    const progress = (step: Step, line = '') => {
      if (step === Step.Install) {
        onLine({ ...INSTALLING, detail: line });
      }
      if (step === Step.Files) {
        onLine(SETTING_UP);
      }
    };

    const made = await scaffoldProject({ parent: plan.folder, stack, template: Template.Blank, name: plan.name, catalog: await catalog() }, designed, progress);
    if (!made.ok || signal.aborted) {
      await clear(dir, existed);

      return failed(signal.aborted ? BuildFailure.Cancelled : BuildFailure.ScaffoldFailed);
    }

    writeFirstRequest(made.dir, { agent: connected, request: plan.request.text, prompt: firstPagePrompt(stack, plan.look, plan.request) });
    onLine(OPENING);
    open(made.dir);
    onLine(ASKING);

    return { ok: true, path: made.dir };
  }
});
