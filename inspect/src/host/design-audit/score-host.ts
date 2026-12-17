import type { ViewMessage } from '../../messages';
import { ToView } from '../../messages';
import { AuditScope, type DesignAudit, type DesignAuditResult } from './design-audit';
import { scoreReportOf, type Sources } from './score-report';

export type ScoreAsk = { route?: string; chat?: string; agent?: string };

export type ScoreDeps = {
  audit: () => DesignAudit;
  base: () => string | null;
  shown: () => string;
  post: (message: ViewMessage) => unknown;
  sources: (selectors: string[]) => Promise<Sources>;
  nameOf: (chat: string) => Promise<string | null>;
};

const NO_SERVER = 'The dev server is not running. Open the project in Feega first.';
const WRONG_ROUTE = 'The route must be a route of the app, like /about.';
const UNNAMED_AGENT = 'An agent';

type Caller = { by: string; route: string };

export function scoreHost({ audit, base, shown, post, sources, nameOf }: ScoreDeps) {
  async function run(scope: AuditScope, url?: string, caller?: Caller): Promise<DesignAuditResult> {
    const result = await audit().run(scope, url);
    await post({ kind: ToView.DesignFindings, scope, ...caller, ...result });

    return result;
  }

  async function ask({ route = shown(), chat, agent }: ScoreAsk): Promise<Record<string, unknown>> {
    const origin = base();
    if (origin === null) {
      return { error: NO_SERVER };
    }
    const url = new URL(route, origin);
    if (url.origin !== new URL(origin).origin) {
      return { error: WRONG_ROUTE };
    }
    const by = agent ?? (chat ? await nameOf(chat) : null) ?? UNNAMED_AGENT;
    const caller = { by, route: url.pathname };
    const result = await run(AuditScope.Browser, url.href, caller);
    const selectors = result.findings.flatMap((one) => (one.selector ? [one.selector] : []));

    return scoreReportOf(result, caller, selectors.length ? await sources(selectors) : {});
  }

  return { run, ask };
}
