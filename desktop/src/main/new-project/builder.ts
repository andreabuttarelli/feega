import type { ScaffoldPorts } from '../../../../cli/lib/scaffold/scaffold';
import { Step } from '../../../../cli/lib/scaffold/step';
import { Template } from '../../../../cli/lib/scaffold/templates';
import type { Catalog } from '../../../../packages/library/src/catalog';
import { writeFirstRequest } from '../../../../inspect/src/host/first-request';
import type { AcpId } from '../../../../inspect/src/host/ai/acp-agents';
import { BuildFailure, type BuildLine, type BuildPlan, type BuildResult, type Builder } from '../../../../packages/home-ui/src/new-project/model';
import { withDesign } from './design-files';
import { firstPagePrompt } from './first-page';
import { STACK_OF, freshScaffold, targetOf } from './fresh-scaffold';

export type BuilderDeps = {
  catalog: () => Promise<Catalog>;
  ports: (signal: AbortSignal) => ScaffoldPorts;
  agent: () => AcpId | null;
  open: (dir: string) => void;
};

const STEPS = 4;

const SETTING_UP: BuildLine = { text: 'Setting up the project', detail: 'files, your design system as tokens, fonts', step: 1, steps: STEPS };

const INSTALLING = { text: 'Installing the packages', step: 2, steps: STEPS };

const OPENING: BuildLine = { text: 'Opening the editor', detail: 'your project is a tab now', step: 3, steps: STEPS };

const ASKING: BuildLine = { text: 'Asking your agent for the first page', detail: 'you can follow it in the chat', step: 4, steps: STEPS };

const failed = (reason: BuildFailure): BuildResult => ({ ok: false, reason });

export const builder = ({ catalog, ports, agent, open }: BuilderDeps): Builder => ({
  build: async (plan: BuildPlan, onLine, signal) => {
    const connected = agent();
    if (connected === null) {
      return failed(BuildFailure.AgentGone);
    }
    const stack = STACK_OF[plan.framework];
    const base = ports(signal);
    if (await base.occupied(targetOf(plan.folder, plan.name))) {
      return failed(BuildFailure.FolderExists);
    }
    const designed: ScaffoldPorts = { ...base, write: (target, files) => base.write(target, withDesign(stack, plan.look, files)) };
    const progress = (step: Step, line = '') => {
      if (step === Step.Install) {
        onLine({ ...INSTALLING, detail: line });
      }
      if (step === Step.Files) {
        onLine(SETTING_UP);
      }
    };

    const made = await freshScaffold({ parent: plan.folder, stack, template: Template.Blank, name: plan.name, catalog: await catalog() }, designed, signal, progress);
    if (!made.ok) {
      return failed(signal.aborted ? BuildFailure.Cancelled : BuildFailure.ScaffoldFailed);
    }

    writeFirstRequest(made.dir, { agent: connected, request: plan.request.text, prompt: firstPagePrompt(stack, plan.look, plan.request) });
    onLine(OPENING);
    open(made.dir);
    onLine(ASKING);

    return { ok: true, path: made.dir };
  }
});
