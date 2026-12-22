import { describe, expect, it } from 'vitest';
import { AcpId } from '../host/ai/acp-agents';
import { ToHost } from '../messages';
import { FixStart, fixMessages } from './fix-start';
import { IssueKind, Severity, pageProblems, type Issue } from './site-issues';
import type { FixRun } from './proactive';

const issue = (kind: IssueKind): Issue => ({ kind, severity: Severity.Warning, message: kind, src: null, count: 1 });
const at = (route: string, one: Issue) => ({ page: pageProblems(route, route, [one], { checked: true, changed: false }), issue: one });
const runs: FixRun[] = [{ agent: 'designer', fixes: [at('/pricing', issue(IssueKind.TapSmall)), at('/pricing', issue(IssueKind.ImageNoAlt))], queued: 0 }];
const context = { provider: AcpId.Claude, fileOfRoute: () => null };

describe('what opening the editor sends for the problems it found', () => {
  it('asks the host to propose: no message that starts an agent', () => {
    const messages = fixMessages(runs, FixStart.Ask, context);

    expect(messages.map((message) => message.kind)).toEqual([ToHost.Propose]);
  });

  it('carries each problem as a short finding on its page', () => {
    const [message] = fixMessages(runs, FixStart.Ask, context);

    expect(message).toMatchObject({ agent: 'designer', findings: [{ route: '/pricing' }, { route: '/pricing' }] });
  });

  it('names each kind in the singular and the plural', () => {
    const [message] = fixMessages(runs, FixStart.Ask, context);

    expect(message).toMatchObject({ findings: [{ text: 'tap target smaller than a finger', many: 'tap targets smaller than a finger' }, { text: 'image without a description', many: 'images without a description' }] });
  });

  it('runs straight away only when the user approved the fixes', () => {
    expect(fixMessages(runs, FixStart.Run, context).map((message) => message.kind)).toEqual([ToHost.AiSend]);
  });
});
