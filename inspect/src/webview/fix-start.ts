import { MessageOrigin, ToHost, type HostMessage } from '../messages';
import type { AcpId } from '../host/ai/acp-agents';
import type { Finding } from '../host/ask-first/starters';
import { runPrompt, taskOf } from './fix-run';
import { fixKey, type FixRun } from './proactive';
import type { ReportItem } from './project-report';
import { RULES } from './site-issues';

export enum FixStart {
  Ask = 'ask',
  Run = 'run'
}

type Context = { provider: AcpId; fileOfRoute: (route: string) => string | null };

const findingOf = (item: ReportItem): Finding => ({ key: fixKey(item), text: RULES[item.issue.kind].label.toLowerCase(), many: RULES[item.issue.kind].many.toLowerCase(), route: item.page.route });

const askOf = (run: FixRun, { fileOfRoute }: Context): HostMessage => ({ kind: ToHost.Propose, agent: run.agent, findings: run.fixes.map(findingOf), text: runPrompt(run, fileOfRoute), task: taskOf(run) });

const sendOf = (run: FixRun, { provider, fileOfRoute }: Context): HostMessage => ({ kind: ToHost.AiSend, text: runPrompt(run, fileOfRoute), context: null, images: [], run: provider, slug: run.agent, origin: MessageOrigin.Feega, task: taskOf(run) });

const MESSAGE_OF: Record<FixStart, (run: FixRun, context: Context) => HostMessage> = {
  [FixStart.Ask]: askOf,
  [FixStart.Run]: sendOf
};

export const fixMessages = (runs: FixRun[], start: FixStart, context: Context): HostMessage[] => runs.map((run) => MESSAGE_OF[start](run, context));
